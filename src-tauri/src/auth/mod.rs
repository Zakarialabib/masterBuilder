//! Local master-password auth scaffolding with a pluggable `AuthProvider` trait
//! (OAuth plugs in later without touching consumers).

use crate::db::DbConn;
use crate::db::DbPool;
use crate::error::AppError;
use argon2::password_hash::{
    rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
};
use argon2::Argon2;
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Session {
    pub id: String,
    pub user_id: String,
    pub token: String,
    pub expires_at: String, // ISO-8601
    pub tenant_id: Option<String>,
    pub role: Option<String>,
}

pub struct AuthState {
    pub current: RwLock<Option<Session>>,
    /// Pluggable provider. Today `LocalProvider`; OAuth slots in with zero
    /// consumer change (the IPC commands call `state.auth.provider`).
    pub provider: Arc<dyn AuthProvider>,
}

impl AuthState {
    pub fn new(provider: Arc<dyn AuthProvider>) -> Self {
        Self {
            current: RwLock::new(None),
            provider,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum LoginCredentials {
    Local { username: String, password: String },
    // OAuth { provider, code } reserved for later.
}

#[async_trait::async_trait]
pub trait AuthProvider: Send + Sync {
    async fn login(&self, creds: LoginCredentials) -> Result<Session, AppError>;
    async fn logout(&self, token: &str) -> Result<(), AppError>;
    async fn validate(&self, token: &str) -> Result<Session, AppError>;
}

/// Argon2id local provider.
pub struct LocalProvider {
    pool: DbPool,
}

impl LocalProvider {
    pub fn new(pool: DbPool) -> Self {
        Self { pool }
    }

    fn conn(&self) -> Result<DbConn, AppError> {
        self.pool
            .get()
            .map_err(|e| AppError::Database(e.to_string()))
    }

    pub fn hash(password: &str) -> Result<String, AppError> {
        let salt = SaltString::generate(&mut OsRng);
        let hash = Argon2::default()
            .hash_password(password.as_bytes(), &salt)
            .map_err(|e| AppError::Auth(e.to_string()))?
            .to_string();
        Ok(hash)
    }

    fn verify(hash: &str, password: &str) -> Result<bool, AppError> {
        let parsed = PasswordHash::new(hash).map_err(|e| AppError::Auth(e.to_string()))?;
        Ok(Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok())
    }

    /// Seed a default admin on first run; returns true if a force-pw-change is required.
    pub fn ensure_default_user(&self) -> Result<bool, AppError> {
        let conn = self.conn()?;
        // Phase D (bounded multi-tenancy): extend users with tenant_id + role.
        let _ = conn.execute_batch("ALTER TABLE users ADD COLUMN tenant_id TEXT;");
        let _ =
            conn.execute_batch("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';");
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))?;
        if count > 0 {
            return Ok(false);
        }
        let _id = uuid::Uuid::new_v4().to_string();
        let now = chrono::Utc::now().to_rfc3339();
        let hash = Self::hash("admin123")?; // documented default; force change on first login
        conn.execute(
            "INSERT INTO users (id, username, password_hash, tenant_id, role, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            rusqlite::params!["admin", "admin", &hash, "root", "admin", &now, &now],
        )?;
        Ok(true)
    }

    /// Load a user's tenant_id + role for session construction.
    fn user_scope(&self, user_id: &str) -> (Option<String>, Option<String>) {
        if let Ok(row) = self.conn().and_then(|c| {
            c.query_row(
                "SELECT tenant_id, role FROM users WHERE id = ?1 OR username = ?1",
                [user_id],
                |r| {
                    Ok((
                        r.get::<_, Option<String>>(0)?,
                        r.get::<_, Option<String>>(1)?,
                    ))
                },
            )
            .map_err(|e| AppError::Database(e.to_string()))
        }) {
            row
        } else {
            (None, None)
        }
    }
}

#[async_trait::async_trait]
impl AuthProvider for LocalProvider {
    async fn login(&self, creds: LoginCredentials) -> Result<Session, AppError> {
        let LoginCredentials::Local { username, password } = creds;
        let conn = self.conn()?;
        let row: (String, String) = conn.query_row(
            "SELECT id, password_hash FROM users WHERE username = ?1",
            [username],
            |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
        )?;
        if !Self::verify(&row.1, &password)? {
            return Err(AppError::Auth("invalid credentials".into()));
        }
        let token = uuid::Uuid::new_v4().to_string();
        let expires = chrono::Utc::now() + chrono::Duration::days(7);
        let (tenant_id, role) = self.user_scope(&row.0);
        let session = Session {
            id: uuid::Uuid::new_v4().to_string(),
            user_id: row.0.clone(),
            token: token.clone(),
            expires_at: expires.to_rfc3339(),
            tenant_id,
            role,
        };
        conn.execute(
            "INSERT INTO sessions (id, user_id, token, expires_at, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![
                &session.id,
                &session.user_id,
                &session.token,
                &session.expires_at,
                chrono::Utc::now().to_rfc3339()
            ],
        )?;
        Ok(session)
    }

    async fn logout(&self, token: &str) -> Result<(), AppError> {
        self.conn()?
            .execute("DELETE FROM sessions WHERE token = ?1", [token])?;
        Ok(())
    }

    async fn validate(&self, token: &str) -> Result<Session, AppError> {
        let conn = self.conn()?;
        let s: Session = conn.query_row(
            "SELECT id, user_id, token, expires_at FROM sessions WHERE token = ?1",
            [token],
            |r| {
                Ok(Session {
                    id: r.get(0)?,
                    user_id: r.get(1)?,
                    token: r.get(2)?,
                    expires_at: r.get(3)?,
                    tenant_id: None,
                    role: None,
                })
            },
        )?;
        // Derive tenant/role from the user record (sessions table is tenant-agnostic).
        let (tenant_id, role) = self.user_scope(&s.user_id);
        let mut s = s;
        s.tenant_id = tenant_id;
        s.role = role;
        if chrono::DateTime::parse_from_rfc3339(&s.expires_at)
            .map(|t| t < chrono::Utc::now())
            .unwrap_or(true)
        {
            return Err(AppError::Auth("session expired".into()));
        }
        Ok(s)
    }
}

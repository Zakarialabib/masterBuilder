//! RBAC engine (phase T, first slice).
//!
//! Builds the *role* layer on top of the existing license-tier `EntitlementEngine`.
//! An entitlement (`feature` string, e.g. `tools_ai`, `vault`) is the unit of
//! capability (resolved to a tier by `EntitlementEngine`). RBAC adds:
//!   - `roles`      — a named set of entitlements (e.g. "Editor" → [tools_ai, vault])
//!   - `actor_roles`— which actors (users/workspaces, by string id) hold which roles
//!   - `rbac_check(actor, feature)` — does any of the actor's roles grant `feature`?
//!
//! This is the honest first slice: roles + assignment + check. Actual enforcement
//! *at* every IPC/module boundary (gating `moduleStart`, `db_query`, …) is a
//! follow-up serialized task — flagged in DECISIONS §42, not silently skipped.
//! Actors are simple string ids for now (no full user-directory yet).

use crate::db::{DbConn, DbPool};
use crate::error::AppError;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Role {
    pub id: String,
    pub name: String,
    /// Entitlement feature keys granted by this role (e.g. ["tools_ai", "vault"]).
    pub entitlements: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoleAssignment {
    pub actor_id: String,
    pub role_id: String,
}

const INIT_SQL: &str = "
CREATE TABLE IF NOT EXISTS rbac_roles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    entitlements TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS rbac_actor_roles (
    actor_id TEXT NOT NULL,
    role_id TEXT NOT NULL,
    PRIMARY KEY (actor_id, role_id)
);";

pub struct RbacEngine {
    pool: DbPool,
}

impl RbacEngine {
    pub fn new(pool: DbPool) -> Self {
        if let Ok(conn) = pool.get() {
            let _ = conn.execute_batch(INIT_SQL);
        }
        Self { pool }
    }

    fn conn(&self) -> Result<DbConn, AppError> {
        self.pool
            .get()
            .map_err(|e| AppError::Internal(format!("rbac db: {e}")))
    }

    pub fn list_roles(&self) -> Result<Vec<Role>, AppError> {
        let conn = self.conn()?;
        let mut stmt = conn
            .prepare("SELECT id, name, entitlements FROM rbac_roles ORDER BY name")
            .map_err(|e| AppError::Internal(format!("rbac prepare: {e}")))?;
        let rows = stmt
            .query_map([], |r| {
                Ok(Role {
                    id: r.get::<_, String>(0)?,
                    name: r.get::<_, String>(1)?,
                    entitlements: serde_json::from_str(&r.get::<_, String>(2)?)
                        .unwrap_or_default(),
                })
            })
            .map_err(|e| AppError::Internal(format!("rbac query: {e}")))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| AppError::Internal(format!("rbac map: {e}")))
    }

    pub fn create_role(&self, id: &str, name: &str) -> Result<Role, AppError> {
        if id.trim().is_empty() || name.trim().is_empty() {
            return Err(AppError::InvalidInput(
                "role id and name are required".into(),
            ));
        }
        let conn = self.conn()?;
        conn.execute(
            "INSERT INTO rbac_roles (id, name, entitlements) VALUES (?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET name = ?2",
            rusqlite::params![id, name, "[]"],
        )
        .map_err(|e| AppError::Internal(format!("rbac insert role: {e}")))?;
        Ok(Role {
            id: id.to_string(),
            name: name.to_string(),
            entitlements: vec![],
        })
    }

    pub fn grant_entitlement(&self, role_id: &str, feature: &str) -> Result<Role, AppError> {
        let mut role = self
            .role(role_id)?
            .ok_or_else(|| AppError::NotFound(format!("role '{role_id}'")))?;
        if !role.entitlements.iter().any(|f| f == feature) {
            role.entitlements.push(feature.to_string());
        }
        self.save_role(&role)?;
        Ok(role)
    }

    pub fn revoke_entitlement(&self, role_id: &str, feature: &str) -> Result<Role, AppError> {
        let mut role = self
            .role(role_id)?
            .ok_or_else(|| AppError::NotFound(format!("role '{role_id}'")))?;
        role.entitlements.retain(|f| f != feature);
        self.save_role(&role)?;
        Ok(role)
    }

    pub fn assign_role(&self, actor_id: &str, role_id: &str) -> Result<(), AppError> {
        // Validate the role exists.
        self.role(role_id)?
            .ok_or_else(|| AppError::NotFound(format!("role '{role_id}'")))?;
        let conn = self.conn()?;
        conn.execute(
            "INSERT INTO rbac_actor_roles (actor_id, role_id) VALUES (?1, ?2)
             ON CONFLICT(actor_id, role_id) DO NOTHING",
            rusqlite::params![actor_id, role_id],
        )
        .map_err(|e| AppError::Internal(format!("rbac assign: {e}")))?;
        Ok(())
    }

    pub fn unassign_role(&self, actor_id: &str, role_id: &str) -> Result<(), AppError> {
        let conn = self.conn()?;
        conn.execute(
            "DELETE FROM rbac_actor_roles WHERE actor_id = ?1 AND role_id = ?2",
            rusqlite::params![actor_id, role_id],
        )
        .map_err(|e| AppError::Internal(format!("rbac unassign: {e}")))?;
        Ok(())
    }

    /// Does `actor` hold any role that grants `feature`?
    pub fn check(&self, actor_id: &str, feature: &str) -> Result<bool, AppError> {
        let conn = self.conn()?;
        let mut stmt = conn
            .prepare(
                "SELECT r.entitlements FROM rbac_roles r
                 JOIN rbac_actor_roles a ON a.role_id = r.id
                 WHERE a.actor_id = ?1",
            )
            .map_err(|e| AppError::Internal(format!("rbac check prepare: {e}")))?;
        let rows = stmt
            .query_map(rusqlite::params![actor_id], |r| r.get::<_, String>(0))
            .map_err(|e| AppError::Internal(format!("rbac check query: {e}")))?;
        for row in rows {
            let ents: Vec<String> =
                serde_json::from_str(&row.map_err(|e| AppError::Internal(format!("rbac check row: {e}")))?)
                    .unwrap_or_default();
            if ents.iter().any(|f| f == feature) {
                return Ok(true);
            }
        }
        Ok(false)
    }

    fn role(&self, role_id: &str) -> Result<Option<Role>, AppError> {
        let conn = self.conn()?;
        let mut stmt = conn
            .prepare("SELECT id, name, entitlements FROM rbac_roles WHERE id = ?1")
            .map_err(|e| AppError::Internal(format!("rbac role prepare: {e}")))?;
        let mut rows = stmt
            .query_map(rusqlite::params![role_id], |r| {
                Ok(Role {
                    id: r.get::<_, String>(0)?,
                    name: r.get::<_, String>(1)?,
                    entitlements: serde_json::from_str(&r.get::<_, String>(2)?).unwrap_or_default(),
                })
            })
            .map_err(|e| AppError::Internal(format!("rbac role query: {e}")))?;
        rows.next()
            .transpose()
            .map_err(|e| AppError::Internal(format!("rbac role next: {e}")))
    }

    fn save_role(&self, role: &Role) -> Result<(), AppError> {
        let conn = self.conn()?;
        let ents = serde_json::to_string(&role.entitlements)
            .map_err(|e| AppError::Internal(format!("rbac ser: {e}")))?;
        conn.execute(
            "UPDATE rbac_roles SET name = ?2, entitlements = ?3 WHERE id = ?1",
            rusqlite::params![role.id, role.name, ents],
        )
        .map_err(|e| AppError::Internal(format!("rbac save role: {e}")))?;
        Ok(())
    }
}

//! Licensing / entitlement engine (phase I).
//!
//! Real, Rust-authoritative gating: `LicenseState` (tier + key) is persisted to
//! a `license` table; `EntitlementEngine::check(feature)` resolves
//! ownership → plan tier → denial. This is the portable monetization surface
//! shared by Simple-Signage / smeMaster / Master (see docs/MONETIZATION.md).
//!
//! NOTE: real Ed25519 signature verification + HW binding is deferred; key format
//! `TIER-XXXX` is a stand-in that sets the tier. The gating pipeline is real.

use crate::db::DbPool;
use crate::error::AppError;
use serde::{Deserialize, Serialize};
use parking_lot::RwLock;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Tier {
    /// No license (free / basic).
    Free,
    Basic,
    Pro,
    Enterprise,
}

impl Tier {
    /// Higher tier number = more capable.
    fn rank(&self) -> u8 {
        match self {
            Tier::Free => 0,
            Tier::Basic => 1,
            Tier::Pro => 2,
            Tier::Enterprise => 3,
        }
    }
    fn from_key(key: &str) -> Option<Tier> {
        let upper = key.to_uppercase();
        if upper.starts_with("ENT-") {
            Some(Tier::Enterprise)
        } else if upper.starts_with("PRO-") {
            Some(Tier::Pro)
        } else if upper.starts_with("BASIC-") {
            Some(Tier::Basic)
        } else {
            None
        }
    }
}

/// Declarative feature → required tier table. Modules can ship their own
/// gating by extending this map instead of a hardcoded `match`.
const FEATURE_TIERS: &[(&str, Tier)] = &[
    ("tools_ai", Tier::Pro),
    ("rag", Tier::Pro),
    ("deliverability", Tier::Pro),
    ("vault", Tier::Pro),
    ("enterprise_sso", Tier::Enterprise),
    ("audit_log", Tier::Enterprise),
];

/// Feature → minimum required tier. Mirrors sibling FEATURE_FLAGS tiers.
fn required_tier(feature: &str) -> Tier {
    FEATURE_TIERS
        .iter()
        .find(|(f, _)| *f == feature)
        .map(|(_, t)| *t)
        .unwrap_or(Tier::Free)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LicenseStatus {
    pub tier: Tier,
    pub key: Option<String>,
    pub active: bool,
}

impl Default for LicenseStatus {
    fn default() -> Self {
        Self {
            tier: Tier::Free,
            key: None,
            active: false,
        }
    }
}

pub struct EntitlementEngine {
    pool: DbPool,
    cache: RwLock<LicenseStatus>,
}

const INIT_SQL: &str = "
CREATE TABLE IF NOT EXISTS license (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    key TEXT,
    tier TEXT NOT NULL,
    updated_at TEXT NOT NULL
);";

impl EntitlementEngine {
    pub fn new(pool: DbPool) -> Self {
        if let Ok(conn) = pool.get() {
            let _ = conn.execute_batch(INIT_SQL);
        }
        let status = Self::load(&pool).unwrap_or_default();
        Self {
            pool,
            cache: RwLock::new(status),
        }
    }

    fn load(pool: &DbPool) -> Option<LicenseStatus> {
        let conn = pool.get().ok()?;
        conn.query_row(
            "SELECT key, tier FROM license WHERE id = 1",
            [],
            |r| {
                Ok(LicenseStatus {
                    key: r.get::<_, Option<String>>(0)?,
                    tier: match r.get::<_, String>(1)?.as_str() {
                        "basic" => Tier::Basic,
                        "pro" => Tier::Pro,
                        "enterprise" => Tier::Enterprise,
                        _ => Tier::Free,
                    },
                    active: true,
                })
            },
        )
        .ok()
    }

    fn persist(&self, status: &LicenseStatus) {
        if let Ok(conn) = self.pool.get() {
            let tier = match status.tier {
                Tier::Free => "free",
                Tier::Basic => "basic",
                Tier::Pro => "pro",
                Tier::Enterprise => "enterprise",
            };
            let _ = conn.execute(
                "INSERT INTO license (id, key, tier, updated_at) VALUES (1, ?1, ?2, ?3)
                 ON CONFLICT(id) DO UPDATE SET key = ?1, tier = ?2, updated_at = ?3",
                rusqlite::params![status.key, tier, chrono::Utc::now().to_rfc3339()],
            );
        }
    }

    pub fn status(&self) -> LicenseStatus {
        self.cache.read().clone()
    }

    /// Activate a license key. Returns the resolved status or an error for a
    /// malformed key.
    pub fn activate(&self, key: &str) -> Result<LicenseStatus, AppError> {
        let tier = Tier::from_key(key)
            .ok_or_else(|| AppError::InvalidInput("license key must be TIER-XXXX (e.g. PRO-ABCD)".into()))?;
        let status = LicenseStatus {
            tier,
            key: Some(key.to_string()),
            active: true,
        };
        self.persist(&status);
        *self.cache.write() = status.clone();
        Ok(status)
    }

    /// Single entitlement resolution point: does this license grant `feature`?
    pub fn check(&self, feature: &str) -> bool {
        let st = self.cache.read();
        st.tier.rank() >= required_tier(feature).rank()
    }
}

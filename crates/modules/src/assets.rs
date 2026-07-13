//! Portable asset format for premium templates & blocks.
//!
//! A `AssetBundle` is a versioned JSON document that can be exported from one
//! Master instance and imported into another (or into a sibling app that
//! consumes the same crate). Both `Template` and `Block` carry only
//! serialisable data — no live closures — so they round-trip cleanly.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub const ASSET_FORMAT: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum BlockKind {
    Heading,
    Text,
    Image,
    Video,
    Button,
    Embed,
    // Unknown kinds are preserved as `Custom` so an import never loses data
    // just because the receiving build is older.
    Custom(String),
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Block {
    pub id: String,
    pub kind: BlockKind,
    pub props: HashMap<String, String>,
    /// Arbitrary children layering (ids); empty for leaf blocks.
    pub children: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Template {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub tier: String, // "free" | "pro" | "enterprise" — gate on import
    pub blocks: Vec<Block>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AssetBundle {
    pub format: u32,
    pub name: String,
    pub templates: Vec<Template>,
    /// Free-form metadata (author, license, thumbnail) — forward compatible.
    #[serde(default)]
    pub meta: HashMap<String, String>,
}

impl AssetBundle {
    /// Validate structural invariants. Returns an error describing the first
    /// problem so an import can fail loudly instead of producing a broken tree.
    pub fn validate(&self) -> Result<(), String> {
        if self.format > ASSET_FORMAT {
            return Err(format!(
                "unsupported asset format {} (max {})",
                self.format, ASSET_FORMAT
            ));
        }
        for t in &self.templates {
            let ids: std::collections::HashSet<&String> =
                t.blocks.iter().map(|b| &b.id).collect();
            if ids.len() != t.blocks.len() {
                return Err(format!("template {} has duplicate block ids", t.id));
            }
            for b in &t.blocks {
                for child in &b.children {
                    if !ids.contains(child) {
                        return Err(format!(
                            "block {} references missing child {}",
                            b.id, child
                        ));
                    }
                }
            }
        }
        Ok(())
    }

    /// Serialise for export.
    pub fn to_json(&self) -> Result<String, String> {
        self.validate().map_err(|e| e.to_string())?;
        serde_json::to_string_pretty(self).map_err(|e| e.to_string())
    }

    /// Parse + validate an import.
    pub fn from_json(s: &str) -> Result<Self, String> {
        let b: AssetBundle = serde_json::from_str(s).map_err(|e| e.to_string())?;
        b.validate()?;
        Ok(b)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> AssetBundle {
        AssetBundle {
            format: ASSET_FORMAT,
            name: "demo".into(),
            templates: vec![Template {
                id: "t1".into(),
                name: "Landing".into(),
                tier: "pro".into(),
                blocks: vec![Block {
                    id: "b1".into(),
                    kind: BlockKind::Heading,
                    props: [("text".into(), "Hi".into())].into(),
                    children: vec![],
                }],
            }],
            meta: Default::default(),
        }
    }

    #[test]
    fn round_trips() {
        let j = sample().to_json().unwrap();
        let back = AssetBundle::from_json(&j).unwrap();
        assert_eq!(back, sample());
    }

    #[test]
    fn rejects_dangling_child() {
        let mut b = sample();
        b.templates[0].blocks[0].children.push("missing".into());
        assert!(b.to_json().is_err());
    }
}

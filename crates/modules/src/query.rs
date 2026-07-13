//! Portable, injection-safe query representation.
//!
//! Shared by the host (`db::dynamic`) and any sidecar module so a structured
//! read has exactly one wire format. Identifiers are validated at execution
//! time on the host side; this module only defines the shape.

use serde::{Deserialize, Serialize};

/// A single WHERE predicate. `value` is bound (never interpolated).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Filter {
    pub column: String,
    /// Supported by the host: = != > < >= <= like
    pub op: String,
    pub value: serde_json::Value,
}

/// Structured read request backing the CrudBuilder grid and module queries.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct QueryRequest {
    pub table: String,
    #[serde(default)]
    pub filters: Vec<Filter>,
    /// Validated column name; empty = natural order.
    #[serde(default)]
    pub order_by: String,
    #[serde(default)]
    pub desc: bool,
    #[serde(default = "default_limit")]
    pub limit: u32,
    #[serde(default)]
    pub offset: u32,
}

fn default_limit() -> u32 {
    100
}

/// Columnar result (array of objects).
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct QueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<serde_json::Value>,
}

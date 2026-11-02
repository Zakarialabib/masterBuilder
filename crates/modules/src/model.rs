//! Dynamic "Model" abstraction — the Frappe-Doctype / Strapi-content-type leap.
//!
//! A `ModelDef` is ONE definition that generates four surfaces at once:
//!   1. a DB table (via `db::dynamic::create_table` from `fields`),
//!   2. a list/detail auto-form UI (CrudBuilder consumes `fields`),
//!   3. a typed query/insert API (`db_query` / `db_insert` with the same fields),
//!   4. a permission hook (`read`/`write` capability + entitlement feature).
//!
//! This is what turns Master from "three builders" into "an app platform": a user
//! defines a CRM object once, and the table + form + API + gating all appear without
//! hand-written CRUD. The shape is shared (no Tauri dep) so sibling apps and sidecar
//! modules speak the same model contract.

use serde::{Deserialize, Serialize};

/// Supported field types. Maps 1:1 onto `db::dynamic` SQL types so a model field
/// generates a column with zero translation.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum FieldType {
    Text,
    Integer,
    Real,
    Boolean,
    Blob,
    /// A foreign key to another model's table (stored as INTEGER referencing id).
    Reference,
}

impl FieldType {
    /// The SQL column type this field compiles to.
    pub fn sql_type(&self) -> &'static str {
        match self {
            FieldType::Text => "TEXT",
            FieldType::Integer => "INTEGER",
            FieldType::Real => "REAL",
            FieldType::Boolean => "BOOLEAN",
            FieldType::Blob => "BLOB",
            FieldType::Reference => "INTEGER",
        }
    }

    /// The form widget the UI should render.
    pub fn widget(&self) -> &'static str {
        match self {
            FieldType::Boolean => "checkbox",
            FieldType::Integer | FieldType::Real => "number",
            FieldType::Reference => "select",
            FieldType::Blob => "file",
            FieldType::Text => "text",
        }
    }
}

/// A single field of a model.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ModelField {
    pub name: String,
    #[serde(rename = "type")]
    pub field_type: FieldType,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub nullable: bool,
    #[serde(default)]
    pub unique: bool,
    /// For `Reference` fields: the target model id (the table name).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub references: Option<String>,
    /// Optional UI placeholder / help text.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub placeholder: Option<String>,
}

/// Permission surface for a model. Deny-by-default: the host refuses read/write
/// if the caller lacks the capability (see phase Q enforcement; here it is the
/// declarative shape the capability-bus will check).
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
pub struct ModelPermissions {
    #[serde(default)]
    pub read_capability: Option<String>,
    #[serde(default)]
    pub write_capability: Option<String>,
    /// Entitlement feature that must be active to use this model at all.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub entitlement: Option<String>,
}

/// One model definition. Serializes to JSON for persistence in the `models` table.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ModelDef {
    /// Stable id; also the DB table name. Must be a valid identifier.
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub description: String,
    pub fields: Vec<ModelField>,
    #[serde(default)]
    pub permissions: ModelPermissions,
    /// Suite this model belongs to (business | signage | infrastructure | cross).
    #[serde(default)]
    pub suite: String,
}

impl ModelDef {
    /// Validate a model definition before persisting / building its table.
    pub fn validate(&self) -> Result<(), String> {
        let id = self.id.trim();
        if id.is_empty() {
            return Err("model id is required".into());
        }
        if !is_valid_identifier(id) {
            return Err(format!("invalid model id '{}' (use letters/_/digits)", id));
        }
        if self.fields.is_empty() {
            return Err("a model needs at least one field".into());
        }
        let mut seen = std::collections::HashSet::new();
        for f in &self.fields {
            if !is_valid_identifier(&f.name) {
                return Err(format!("invalid field name '{}'", f.name));
            }
            if !seen.insert(f.name.clone()) {
                return Err(format!("duplicate field '{}'", f.name));
            }
            if f.field_type == FieldType::Reference
                && f.references.as_deref().map_or(true, |r| r.is_empty())
            {
                return Err(format!(
                    "reference field '{}' needs a 'references' target",
                    f.name
                ));
            }
        }
        Ok(())
    }

    /// Build a `TableSpec` from this model's fields (the SDK-portable shape the
    /// host turns into a real `CREATE TABLE`). The implicit `id` PK is added by
    /// the host's `create_table` if absent.
    pub fn to_table_spec(&self, drop_if_exists: bool) -> TableSpec {
        let columns = self
            .fields
            .iter()
            .map(|f| ColumnSpec {
                name: f.name.clone(),
                sql_type: f.field_type.sql_type().to_string(),
                nullable: f.nullable,
                primary_key: false,
                unique: f.unique,
            })
            .collect();
        TableSpec {
            name: self.id.clone(),
            columns,
            drop_if_exists,
        }
    }
}

/// A column in a `TableSpec` — the SDK-portable column definition. The host maps
/// this onto its own `CreateTableRequest` / `ColumnDef`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ColumnSpec {
    pub name: String,
    pub sql_type: String,
    #[serde(default)]
    pub nullable: bool,
    #[serde(default)]
    pub primary_key: bool,
    #[serde(default)]
    pub unique: bool,
}

/// SDK-portable table definition produced by a `ModelDef`. The host is
/// responsible for turning this into its native DDL.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TableSpec {
    pub name: String,
    pub columns: Vec<ColumnSpec>,
    #[serde(default)]
    pub drop_if_exists: bool,
}

fn is_valid_identifier(s: &str) -> bool {
    !s.is_empty()
        && s.chars()
            .next()
            .map_or(false, |c| c.is_ascii_alphabetic() || c == '_')
        && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        && !is_reserved(s)
}

fn is_reserved(s: &str) -> bool {
    const RESERVED: &[&str] = &[
        "SELECT",
        "INSERT",
        "UPDATE",
        "DELETE",
        "DROP",
        "TABLE",
        "WHERE",
        "FROM",
        "INDEX",
        "COLUMN",
        "KEY",
        "PRIMARY",
        "FOREIGN",
        "NULL",
        "NOT",
        "DEFAULT",
        "TRUE",
        "FALSE",
        "AND",
        "OR",
        "AS",
        "ON",
        "JOIN",
        "UNION",
        "ALL",
        "ORDER",
        "GROUP",
        "BY",
        "LIMIT",
        "OFFSET",
        "INTO",
        "VALUES",
        "SET",
        "ALTER",
        "ADD",
        "CONSTRAINT",
        "UNIQUE",
        "CHECK",
        "CREATE",
        "VIEW",
        "TRIGGER",
        "IF",
        "EXISTS",
        "REPLACE",
        "INT",
        "TEXT",
        "BLOB",
        "REAL",
        "NUMERIC",
        "ID",
    ];
    RESERVED.contains(&s.to_uppercase().as_str())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> ModelDef {
        ModelDef {
            id: "contact".into(),
            label: "Contact".into(),
            description: "A CRM contact".into(),
            fields: vec![
                ModelField {
                    name: "full_name".into(),
                    field_type: FieldType::Text,
                    label: "Full name".into(),
                    nullable: false,
                    unique: false,
                    references: None,
                    placeholder: Some("Jane Doe".into()),
                },
                ModelField {
                    name: "age".into(),
                    field_type: FieldType::Integer,
                    label: "Age".into(),
                    nullable: true,
                    unique: false,
                    references: None,
                    placeholder: None,
                },
            ],
            permissions: ModelPermissions::default(),
            suite: "business".into(),
        }
    }

    #[test]
    fn valid_model_passes() {
        assert!(sample().validate().is_ok());
    }

    #[test]
    fn rejects_sql_reserved_id() {
        let mut m = sample();
        m.id = "select".into();
        assert!(m.validate().is_err());
    }

    #[test]
    fn rejects_reference_without_target() {
        let mut m = sample();
        m.fields.push(ModelField {
            name: "boss".into(),
            field_type: FieldType::Reference,
            label: "Boss".into(),
            nullable: true,
            unique: false,
            references: None,
            placeholder: None,
        });
        assert!(m.validate().is_err());
    }

    #[test]
    fn to_table_spec_maps_types() {
        let spec = sample().to_table_spec(false);
        assert_eq!(spec.name, "contact");
        assert_eq!(spec.columns.len(), 2);
        assert_eq!(spec.columns[0].sql_type, "TEXT");
        assert_eq!(spec.columns[1].sql_type, "INTEGER");
        assert!(!spec.columns[0].nullable);
        assert!(spec.columns[1].nullable);
    }
}

//! Host-side integration test for the core dynamic engine (Phase P): define a
//! model → ensure its table → CRUD roundtrip via the capability-less dynamic
//! layer → schema evolution (add/drop column, index) → foreign-key enforcement.
//! Uses a throwaway on-disk SQLite DB + migrations, never the real app data.

use std::sync::Arc;

use master::db::dynamic::{
    add_column, add_foreign_key, add_index, delete_row, drop_column, insert_row, query,
    select_rows, update_row, DynamicDb,
};
use master::db::{open, run_migrations};
use master::models::ModelRegistry;
use master_modules::model::{FieldType, ModelDef, ModelField, ModelPermissions};
use master_modules::query::{Filter, QueryRequest};

fn sample_model() -> ModelDef {
    ModelDef {
        id: "contact".into(),
        label: "Contact".into(),
        description: "CRM contact".into(),
        fields: vec![
            ModelField {
                name: "full_name".into(),
                field_type: FieldType::Text,
                label: "Full name".into(),
                nullable: false,
                unique: true,
                references: None,
                placeholder: None,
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
fn model_definition_builds_table_and_roundtrips_rows() {
    let dir = std::env::temp_dir().join(format!(
        "mt_models_{}_{}.db",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    ));
    let _ = std::fs::remove_file(&dir);
    let pool = open(&dir).expect("open temp db");
    run_migrations(&pool, master::db::BUNDLED_MIGRATIONS).expect("migrations");

    let reg = ModelRegistry::new(pool.clone());
    reg.save(&sample_model()).expect("save model");

    // ensure_all builds the contact table (the boot path).
    reg.ensure_all().expect("ensure_all");

    let ddb = DynamicDb::new(pool.clone());
    let mut vals = std::collections::HashMap::new();
    vals.insert("full_name".into(), serde_json::json!("Ada Lovelace"));
    vals.insert("age".into(), serde_json::json!(36));
    let id = insert_row(&ddb.conn().unwrap(), "contact", &vals).expect("insert");
    assert_eq!(id, 1);

    // query back
    let res = ddb
        .query(&QueryRequest {
            table: "contact".into(),
            filters: vec![Filter {
                column: "full_name".into(),
                op: "=".into(),
                value: serde_json::json!("Ada Lovelace"),
            }],
            order_by: String::new(),
            desc: false,
            limit: 10,
            offset: 0,
        })
        .expect("query");
    assert_eq!(res.rows.len(), 1);
    assert_eq!(res.rows[0]["full_name"], serde_json::json!("Ada Lovelace"));

    // update
    let mut up = std::collections::HashMap::new();
    up.insert("age".into(), serde_json::json!(37));
    update_row(&ddb.conn().unwrap(), "contact", id as i64, &up).expect("update");
    let res = select_rows(&ddb.conn().unwrap(), "contact", 10, 0).expect("select");
    assert_eq!(res.rows[0]["age"], serde_json::json!(37));

    // delete
    delete_row(&ddb.conn().unwrap(), "contact", id as i64).expect("delete");
    let res = select_rows(&ddb.conn().unwrap(), "contact", 10, 0).expect("select");
    assert!(res.rows.is_empty());

    let _ = std::fs::remove_file(&dir);
}

#[test]
fn schema_evolution_add_drop_column_and_index() {
    let dir = std::env::temp_dir().join(format!(
        "mt_models2_{}_{}.db",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    ));
    let _ = std::fs::remove_file(&dir);
    let pool = open(&dir).expect("open temp db");
    run_migrations(&pool, master::db::BUNDLED_MIGRATIONS).expect("migrations");

    let reg = ModelRegistry::new(pool.clone());
    reg.save(&sample_model()).expect("save");
    reg.ensure_all().expect("ensure_all");

    let conn = pool.get().expect("conn");
    // add a column
    add_column(&conn, "contact", "email", "TEXT", true).expect("add_column");
    // unique index on it
    add_index(&conn, "contact", "uniq_email", &["email".into()], true).expect("add_index");
    // drop it again
    drop_column(&conn, "contact", "email").expect("drop_column");

    // table still usable after evolution
    let ddb = DynamicDb::new(pool.clone());
    let mut vals = std::collections::HashMap::new();
    vals.insert("full_name".into(), serde_json::json!("Grace Hopper"));
    let id = insert_row(&ddb.conn().unwrap(), "contact", &vals).expect("insert post-evolution");
    assert_eq!(id, 1);

    let _ = std::fs::remove_file(&dir);
}

/// Autonomous bootstrap seeds a demo model + rows once; a second call is a no-op.
#[test]
fn seed_demo_is_idempotent() {
    let dir = std::env::temp_dir().join(format!(
        "mt_seed_{}_{}.db",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    ));
    let _ = std::fs::remove_file(&dir);
    let pool = open(&dir).expect("open temp db");
    run_migrations(&pool, master::db::BUNDLED_MIGRATIONS).expect("migrations");

    let reg = ModelRegistry::new(pool.clone());
    reg.seed_demo().expect("first seed");
    assert_eq!(reg.list().unwrap().len(), 1, "one demo model");
    let ddb = DynamicDb::new(pool.clone());
    let before = select_rows(&ddb.conn().unwrap(), "contact", 10, 0).expect("select");
    assert_eq!(before.rows.len(), 2, "two demo rows");

    // second seed must not duplicate
    reg.seed_demo().expect("second seed");
    assert_eq!(reg.list().unwrap().len(), 1, "still one model");
    let after = select_rows(&ddb.conn().unwrap(), "contact", 10, 0).expect("select");
    assert_eq!(after.rows.len(), 2, "still two rows");

    let _ = std::fs::remove_file(&dir);
}

#[test]
fn foreign_key_violation_is_rejected() {
    let dir = std::env::temp_dir().join(format!(
        "mt_models3_{}_{}.db",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0)
    ));
    let _ = std::fs::remove_file(&dir);
    let pool = open(&dir).expect("open temp db");
    run_migrations(&pool, master::db::BUNDLED_MIGRATIONS).expect("migrations");

    // Two tables: org (parent) + contact (child referencing org.id).
    let mut org = sample_model();
    org.id = "org".into();
    org.fields[0].name = "name".into();
    org.fields[0].unique = false;
    org.fields[1].name = "kind".into();

    let mut contact = sample_model();
    contact.id = "contact".into();
    contact.fields = vec![ModelField {
        name: "org_id".into(),
        field_type: FieldType::Reference,
        label: "Org".into(),
        nullable: false,
        unique: false,
        references: Some("org".into()),
        placeholder: None,
    }];

    let reg = ModelRegistry::new(pool.clone());
    reg.save(&org).expect("save org");
    reg.save(&contact).expect("save contact");
    reg.ensure_all().expect("ensure_all");
    let conn = pool.get().expect("conn");
    add_foreign_key(&conn, "contact", "org_id", "org", "id").expect("add fk");

    let ddb = DynamicDb::new(pool.clone());
    // no org row → referencing must fail
    let mut bad = std::collections::HashMap::new();
    bad.insert("org_id".into(), serde_json::json!(99));
    let err = insert_row(&ddb.conn().unwrap(), "contact", &bad);
    assert!(err.is_err(), "FK violation should be rejected");

    // create org, then reference succeeds
    let mut o = std::collections::HashMap::new();
    o.insert("name".into(), serde_json::json!("Acme"));
    let org_id = insert_row(&ddb.conn().unwrap(), "org", &o).expect("insert org");
    let mut good = std::collections::HashMap::new();
    good.insert("org_id".into(), serde_json::json!(org_id));
    let id = insert_row(&ddb.conn().unwrap(), "contact", &good).expect("insert via fk");
    assert_eq!(id, 1);

    let _ = std::fs::remove_file(&dir);
}

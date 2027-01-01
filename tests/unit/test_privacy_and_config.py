def test_rls_bypass_check_is_not_applicable_on_sqlite(tmp_path):
    from backend.app.db.session import configure_database, dispose_database, runtime_role_bypasses_rls

    configure_database(f"sqlite:///{tmp_path}/x.db")
    try:
        assert runtime_role_bypasses_rls() is None
    finally:
        dispose_database()

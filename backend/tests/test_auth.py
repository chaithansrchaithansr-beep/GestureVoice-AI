def test_register_login_and_profile_lifecycle(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "user1@gesturevoice.ai",
            "full_name": "Ananya Rao",
            "password": "StrongPassword123",
            "preferred_language": "kn",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "email": "user1@gesturevoice.ai",
            "full_name": "Ananya Rao",
            "password": "StrongPassword123",
        },
    )
    assert dup.status_code == 409

    # Protected /me works
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["profile"]["preferred_language"] == "kn"

    # Unauthenticated blocked
    assert client.get("/api/auth/me").status_code == 401

    # Forgot + reset password
    forgot = client.post("/api/auth/forgot-password", json={"email": "user1@gesturevoice.ai"})
    assert forgot.status_code == 200
    reset_token = forgot.json()["dev_reset_token"]
    assert reset_token

    reset = client.post(
        "/api/auth/reset-password",
        json={
            "email": "user1@gesturevoice.ai",
            "reset_token": reset_token,
            "new_password": "NewPassword456",
        },
    )
    assert reset.status_code == 200

    # Login with new password
    login = client.post(
        "/api/auth/login",
        json={"email": "user1@gesturevoice.ai", "password": "NewPassword456"},
    )
    assert login.status_code == 200

    # Delete account
    deleted = client.delete("/api/auth/account", headers={"Authorization": f"Bearer {login.json()['access_token']}"})
    assert deleted.status_code == 200
    assert client.post(
        "/api/auth/login",
        json={"email": "user1@gesturevoice.ai", "password": "NewPassword456"},
    ).status_code == 401

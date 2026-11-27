from tests.conftest import make_hand_frames


def _auth_headers(client, email="trainer@gesturevoice.ai"):
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "full_name": "Trainer User",
            "password": "Password1234",
            "preferred_language": "kn",
        },
    )
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_gesture_creation_training_recognition_and_crud(client):
    headers = _auth_headers(client)

    # 1. Create gesture
    create_res = client.post(
        "/api/gestures",
        headers=headers,
        json={
            "name": "Water Request",
            "category": "food",
            "gesture_type": "dynamic",
            "original_message": "I need water.",
            "preferred_language": "kn",
            "confidence_threshold": 0.72,
        },
    )
    assert create_res.status_code == 201
    gesture = create_res.json()
    gid = gesture["id"]
    assert gesture["translated_message"] == "ನನಗೆ ನೀರು ಬೇಕು."

    # 2. Add 2 training samples
    for cond in ("Standard center pose", "Slightly closer"):
        s_res = client.post(
            f"/api/gestures/{gid}/samples",
            headers=headers,
            json={"condition_tag": cond, "frames": make_hand_frames(spread_factor=1.0, curl_index=1.0)},
        )
        assert s_res.status_code == 201

    # 3. Train gesture
    train_res = client.post(f"/api/gestures/{gid}/train", headers=headers, json={})
    assert train_res.status_code == 200
    trained = train_res.json()
    assert trained["is_trained"] is True
    assert trained["sample_count"] == 2
    assert trained["preview_svg"] is not None

    # 4. Recognize matching gesture
    rec_res = client.post(
        "/api/gestures/recognize",
        headers=headers,
        json={"frames": make_hand_frames(spread_factor=1.02, curl_index=0.98)},
    )
    assert rec_res.status_code == 200
    rec_data = rec_res.json()
    assert rec_data["recognized"] is True
    assert rec_data["gesture_name"] == "Water Request"
    assert rec_data["translated_message"] == "ನನಗೆ ನೀರು ಬೇಕು."
    assert rec_data["confidence"] >= 0.72

    # 5. Unrelated closed-fist / curled pose should NOT falsely trigger high match or returns low confidence
    fist_frames = make_hand_frames(spread_factor=0.1, curl_index=-0.9)
    low_res = client.post(
        "/api/gestures/recognize",
        headers=headers,
        json={"frames": fist_frames, "confidence_threshold": 0.90},
    )
    assert low_res.status_code == 200
    assert low_res.json()["recognized"] is False
    assert low_res.json()["status"] == "unknown"

    # 6. Duplicate, edit, and delete
    dup = client.post(f"/api/gestures/{gid}/duplicate", headers=headers)
    assert dup.status_code == 201
    dup_id = dup.json()["id"]

    upd = client.put(
        f"/api/gestures/{dup_id}",
        headers=headers,
        json={"name": "Water Copy Updated", "preferred_language": "hi"},
    )
    assert upd.status_code == 200
    assert upd.json()["translated_message"] == "मुझे पानी चाहिए।"

    # Cross-user isolation check
    other_headers = _auth_headers(client, email="other@gesturevoice.ai")
    assert client.get(f"/api/gestures/{gid}", headers=other_headers).status_code == 404

    del_res = client.delete(f"/api/gestures/{dup_id}", headers=headers)
    assert del_res.status_code == 204

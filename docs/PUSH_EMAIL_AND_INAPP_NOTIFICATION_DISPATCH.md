# Push, Email and In-App Notification Dispatch (M4.4, OCE-74)

**Issue:** [OCE-74](https://linear.app/oceanedge/issue/OCE-74/m44-push-email-and-in-app-notification-dispatch)  
**Milestone:** M4 — Async Workflows, Integrations & Operational Foundations  
**Document Version:** 1.0  
**Authority:** D17, D25, D13, D14, D18, D20, PRD Section 8.3, NFR-007, NFR-008  

---

## 1. Architectural Scope & Objectives

The Push, Email, and In-App Notification Dispatch subsystem provides a unified, multi-channel alerting infrastructure for Amar School. It standardizes communication across all user-facing platforms (Web, PWA, Android, iOS):
- **In-App Inbox:** Personalized alerts for students, teachers, and staff with real-time read/unread status tracking and badge counts.
- **Push Notifications:** Device token lifecycle management (registration, reactivation, deactivation on logout) and background push delivery via provider interfaces.
- **Email Delivery:** Transactional and broadcast email dispatch via pluggable email providers and local console/memory mocks.
- **Recipient Fan-Out:** High-performance fan-out orchestration across multiple channels and recipients, with automatic handling of missing channels (`SKIPPED` status).

### Key Invariants
- **Provider Portability (D17):** Abstracted through `BasePushProvider` and `BaseEmailProvider`. Commercial push (e.g. Firebase Cloud Messaging / APNS) and email (e.g. SendGrid / Amazon SES) provider selections remain unselected/deferred until deployment. Zero-cost local development and CI testing run against `MockPushProvider` and `MockEmailProvider`.
- **Recipient Fan-Out & Channel Decoupling:** Given a list of target recipients and channels, the service fans out to generate appropriate delivery and inbox items. If a recipient lacks an email address or active push token, delivery is gracefully marked as `SKIPPED` rather than failing the entire batch.
- **In-App Inbox Isolation & User Privacy:** In-app inbox messages are strictly private to the recipient. A user can only inspect, read, or mark their own notifications as read.
- **Idempotency Deduplication:** Dispatch operations accept an `idempotency_key` (namespaced per recipient and channel) to prevent duplicate push alerts, repeated emails, or duplicate inbox entries.
- **Asynchronous Execution & Bounded Retries (M4.1):** Outbound email and push dispatches execute asynchronously via Celery on the dedicated `notifications` queue with bounded exponential backoff retries (up to 3 retries) and dead-letter capture.
- **Strict Server-Side Access Control (D18):** Institution-wide broadcast dispatches are restricted strictly to `HEAD_TEACHER`, `COACHING_DIRECTOR`, and `AUTHORIZED_STAFF`. Students and Teachers are rejected with `403 Forbidden`.

---

## 2. Architecture & Delivery Lifecycle

```text
┌─────────────────────────────────────────────────────────────┐
│                       Amar School                           │
│                   (NotificationService)                     │
└──────────────┬───────────────────────────────┬──────────────┘
               │                               │
       Fan-out │                       Fan-out │
       (Sync)  ▼                       (Async) ▼
┌─────────────────────────────┐ ┌─────────────────────────────┐
│      InAppNotification      │ │    NotificationDelivery     │
│  - Recipient Inbox          │ │  - Channel: PUSH / EMAIL    │
│  - is_read / read_at        │ │  - Status: PENDING/DELIVERED│
│  - Badge Counts             │ │  - Retries & Error Logging  │
└─────────────────────────────┘ └──────────────┬──────────────┘
                                               │
                                       Celery  ▼
                                ┌─────────────────────────────┐
                                │   notifications worker      │
                                │   - dispatch_email_task     │
                                │   - dispatch_push_task      │
                                └─────────────────────────────┘
```

### 2.1 Delivery Status Normalization

| Status | Meaning |
| :--- | :--- |
| `PENDING` | Initial record created in transactional boundary; awaiting worker execution. |
| `QUEUED` | Accepted by provider or external gateway queue. |
| `DELIVERED` | Confirmed successful dispatch to recipient target or handset. |
| `FAILED` | Delivery attempt failed (retries exhausted or permanent rejection). |
| `SKIPPED` | Cleanly bypassed because recipient lacks active device tokens or email address. |

---

## 3. Data Models (`apps.common.notifications.models`)

### 3.1 DeviceToken (`notification_device_tokens`)
Tracks push notification device tokens for authenticated users:
- `id`: UUID primary key.
- `user`: Foreign key to `User` (CASCADE).
- `token`: Device token string (db indexed).
- `platform`: `ANDROID`, `IOS`, or `WEB`.
- `device_name`: Client device label (e.g. 'Pixel 8', 'Chrome MacOS').
- `is_active`: Boolean flag indicating active eligibility.
- `last_used_at`: Timestamp of latest activity or refresh.
- Unique constraint on `("user", "token")`.

### 3.2 InAppNotification (`in_app_notifications`)
User-facing alert inbox:
- `id`: UUID primary key.
- `recipient`: Foreign key to `User` (CASCADE).
- `institution`: Optional Foreign key to `Institution` (SET_NULL).
- `title`: Alert title header.
- `body`: Detailed message text.
- `category`: `ANNOUNCEMENT`, `ATTENDANCE`, `EXAM_RESULT`, `ACADEMIC`, `SYSTEM`, `EMERGENCY`.
- `priority`: `LOW`, `NORMAL`, `HIGH`, `URGENT`.
- `data`: JSONField containing action URLs, entity IDs, and deep links.
- `is_read`: Boolean read status (db indexed).
- `read_at`: Timestamp when marked as read.
- Indexes on `["recipient", "is_read", "created_at"]` and `["institution", "created_at"]`.

### 3.3 NotificationDelivery (`notification_deliveries`)
Audit ledger and lifecycle tracker for outbound deliveries:
- `id`: UUID primary key.
- `institution`: Tenant institution context.
- `channel`: `EMAIL`, `PUSH`, or `IN_APP`.
- `recipient_user`: Associated user recipient.
- `recipient_target`: Target email address, device token, or identifier.
- `status`: `PENDING`, `QUEUED`, `DELIVERED`, `FAILED`, `SKIPPED`.
- `provider`: Provider adapter name (`mock`, `fcm`, `sendgrid`).
- `error_code` & `error_message`: Failure diagnostic details.
- `retry_count`: Count of worker retry attempts executed.
- `idempotency_key`: Deduplication key.
- `in_app_notification`: Optional link to created in-app record.

---

## 4. REST API Specification

### 4.1 Device Token Endpoints
- **Register / Update Device Token:**
  - `POST /api/v1/notifications/devices/`
  - Payload: `{"token": "fcm_token_xyz", "platform": "ANDROID", "device_name": "Pixel 8"}`
  - Response: `201 Created`
- **Deactivate Device Token:**
  - `DELETE /api/v1/notifications/devices/`
  - Payload: `{"token": "fcm_token_xyz"}`
  - Response: `200 OK`

### 4.2 In-App Inbox Endpoints
- **List Inbox Notifications:**
  - `GET /api/v1/notifications/in-app/?is_read=false&category=EXAM_RESULT`
  - Response: `{"count": 2, "unread_count": 2, "results": [...]}`
- **Mark Single Notification Read:**
  - `POST /api/v1/notifications/in-app/<uuid:id>/read/`
  - Response: `200 OK`
- **Mark All Notifications Read:**
  - `POST /api/v1/notifications/in-app/mark-all-read/`
  - Response: `{"message": "Marked 3 notifications as read.", "updated_count": 3}`
- **Unread Badge Count:**
  - `GET /api/v1/notifications/in-app/unread-count/`
  - Response: `{"unread_count": 5}`

### 4.3 Institution Staff Notification Dispatch
- **Multi-Channel Dispatch:**
  - `POST /api/v1/institutions/<institution_id>/notifications/dispatch/`
  - Required Roles: `HEAD_TEACHER`, `COACHING_DIRECTOR`, `AUTHORIZED_STAFF`
  - Payload:
    ```json
    {
      "recipients": [101, 102],
      "channels": ["IN_APP", "PUSH", "EMAIL"],
      "title": "বার্ষিক পরীক্ষার রুটিন",
      "body": "আগামী ২৫ নভেম্বর থেকে পরীক্ষা শুরু হবে।",
      "category": "EXAM_RESULT",
      "priority": "HIGH",
      "recipient_emails": {
        "101": "teacher@school.edu.bd"
      },
      "idempotency_key": "exam_notice_2026_term1"
    }
    ```
  - Response: `201 Created`
- **List Institution Deliveries:**
  - `GET /api/v1/institutions/<institution_id>/notifications/deliveries/?channel=PUSH&status=DELIVERED`
  - Response: `200 OK`
- **Delivery Detail:**
  - `GET /api/v1/institutions/<institution_id>/notifications/deliveries/<uuid:id>/`
  - Response: `200 OK`

---

## 5. Development Mocks & Zero-Cloud Testing

In development (`DEBUG=True`), sent emails and pushes are recorded in-memory:
- `GET /api/v1/dev/messages/` returns:
  - `sms_messages`
  - `email_messages`
  - `push_notifications`
- `DELETE /api/v1/dev/messages/` resets all mock queues.

---

## 6. Automated Test Coverage

The test suite in `apps/common/tests/test_notifications.py` (17 automated tests) validates:
1. **Device Tokens:** Registration, platform validation, updates, deactivation.
2. **In-App Inbox:** Creation, unread badge counts, read marking, mark-all-read, user isolation.
3. **Multi-Channel Fan-Out:** Simultaneous dispatch across in-app, push, and email.
4. **Channel Skipping:** Missing email or inactive device tokens mark delivery as `SKIPPED`.
5. **Idempotency:** Re-dispatch with same key prevents duplicate deliveries.
6. **Background Tasks:** Asynchronous Celery delivery, transient failures, and retries.
7. **REST APIs & Security:** Tenant isolation and server-side role authorization.

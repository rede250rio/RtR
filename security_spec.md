# Security Specification — Oficina Gestor Pro

## 1. Data Invariants
1. **Authenticated & Verified Access Only**: Unauthenticated users or users with `email_verified == false` cannot read, list, or write any workshop, customer, vehicle, inventory, order, payroll, or financial document.
2. **PII Isolation**: Customer records (`phone`, `cpf`, `address`), employee records, and payroll entries are strictly scoped to the owning workshop (`ownerId == request.auth.uid`), authorized workshop members, or the verified bootstrapped admin (`rede250rio@gmail.com`).
3. **Immutable Ownership & Timestamps**: `id`, `ownerId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Strict Payload Shapes (No Ghost Fields)**: Every write validates exact required and allowed field sets via `hasAll` and `hasOnly`, string length bounds, ID regexes (`^[a-zA-Z0-9_-]+$`), and bounded array sizes (`vehicles.size() <= 20`, `items.size() <= 80`).
5. **Terminal State Locking on Service Orders**: Once a service order reaches `status == 'entregue'` and `paid == true`, non-admin users cannot mutate it further.
6. **Master Gate & Existence Checks**: Subcollection documents under `/workshops/{workshopId}/...` verify the parent workshop exists and that the caller is its owner, an authorized member, or verified admin.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Customer Read**: `GET /workshops/oficina-1/customers/c1` without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Write as `rede250rio@gmail.com` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant List Scraping**: `LIST /workshops/other-ws/orders` by non-owner / non-member -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create customer with extra ghost field `isAdmin: true` -> `PERMISSION_DENIED` (blocked by `hasOnly`).
5. **Identity Spoofing on Create**: Create order under `/workshops/ws1/orders/o1` with `ownerId: "victim_uid"` -> `PERMISSION_DENIED`.
6. **Immortal Field Mutation**: Update customer changing `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
7. **Client Clock Forgery**: Create part with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` (`request.time`) -> `PERMISSION_DENIED`.
8. **ID Resource Poisoning**: Create document with 300-character ID or `/` characters -> `PERMISSION_DENIED` (blocked by `isValidId`).
9. **Unbounded Array / Denial-of-Wallet**: Create order with 85 items or customer with 25 vehicles -> `PERMISSION_DENIED`.
10. **Value Poisoning on Update**: Update order setting `discount: "free"` (string instead of number) or negative `amount` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Non-admin updating an order already marked `status: 'entregue'` and `paid: true` -> `PERMISSION_DENIED`.
12. **Self-Privilege Escalation**: Non-owner writing to `/workshops/ws1/members/attacker_uid` -> `PERMISSION_DENIED`.

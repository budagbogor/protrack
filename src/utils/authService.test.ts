import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canActorManageRole,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../../server/authService";

describe("authService", () => {
  it("hashes and verifies passwords with unique random salts", () => {
    const h1 = hashPassword("Rahasia123!");
    const h2 = hashPassword("Rahasia123!");
    assert.notEqual(h1, h2);
    assert.equal(verifyPassword("Rahasia123!", h1), true);
    assert.equal(verifyPassword("SalahPassword", h1), false);
    assert.equal(verifyPassword("Rahasia123!", "invalid-hash"), false);
  });

  it("signs and verifies session tokens and rejects tampering", () => {
    const token = signSessionToken({ uid: "usr-1", role: "super_admin", tv: 1 });
    const parsed = verifySessionToken(token);
    assert.ok(parsed);
    assert.equal(parsed.uid, "usr-1");
    assert.equal(parsed.role, "super_admin");
    assert.equal(parsed.tv, 1);

    const tampered = `${token.slice(0, -2)}xx`;
    assert.equal(verifySessionToken(tampered), null);
    assert.equal(verifySessionToken("not.a.valid.token"), null);
  });

  it("enforces 4-role RBAC management hierarchy (Super Admin, Admin, Dept Lead, Member)", () => {
    assert.equal(canActorManageRole("super_admin", "super_admin"), true);
    assert.equal(canActorManageRole("super_admin", "admin"), true);
    assert.equal(canActorManageRole("super_admin", "dept_lead"), true);
    assert.equal(canActorManageRole("super_admin", "member"), true);

    assert.equal(canActorManageRole("admin", "super_admin"), false);
    assert.equal(canActorManageRole("admin", "admin"), false);
    assert.equal(canActorManageRole("admin", "dept_lead"), true);
    assert.equal(canActorManageRole("admin", "member"), true);

    assert.equal(canActorManageRole("dept_lead", "super_admin"), false);
    assert.equal(canActorManageRole("dept_lead", "admin"), false);
    assert.equal(canActorManageRole("dept_lead", "dept_lead"), false);
    assert.equal(canActorManageRole("dept_lead", "member"), false);

    assert.equal(canActorManageRole("member", "super_admin"), false);
    assert.equal(canActorManageRole("member", "admin"), false);
    assert.equal(canActorManageRole("member", "dept_lead"), false);
    assert.equal(canActorManageRole("member", "member"), false);
  });
});

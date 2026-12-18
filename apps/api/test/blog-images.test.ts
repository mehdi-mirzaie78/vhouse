import assert from "node:assert/strict";
import sharp from "sharp";
import { test } from "node:test";
import { startTestApp } from "./test-app";
import { pruneUnreferenced } from "../src/blog-images";
import { Database } from "../src/database";
import { registerAccount, verificationMailbox } from "./auth-helpers";

test("Private blog image uploads", { timeout: 120000 }, async t => {
  process.env.NODE_ENV = "test";
  process.env.COMMUNITY_ADMIN_HANDLES = "";
  process.env.BLOG_SUBMISSIONS_ENABLED = "true";
  const { app, base } = await startTestApp(t);
  const db = app.get(Database);
  const mailbox = verificationMailbox(t);
  const path = "/me/blog-images";

  function request(cookie: string, target = path, method = "GET", data?: object) {
    return fetch(base + target, {
      method,
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  }
  async function register(handle: string) {
    const cookie = await registerAccount(mailbox, (target, data) => request("", target, "POST", data), {
      handle, name: handle, email: handle + "@example.test", password: "test-password-123",
    });
    const user = await db.user.findUniqueOrThrow({ where: { handle } });
    return { id: user.id, cookie };
  }

  const owner = await register("image-owner");
  const other = await register("image-other");
  const png = await sharp({ create: { width: 32, height: 16, channels: 3, background: "#805610" } }).png().toBuffer();

  await t.test("uploads require a session and valid bounded raster bytes", async () => {
    assert.equal((await request("", path, "POST", { data: png.toString("base64") })).status, 401);
    for (const data of ["!not-base64!", Buffer.from("not an image").toString("base64"), Buffer.from("<svg></svg>").toString("base64")]) {
      assert.equal((await request(owner.cookie, path, "POST", { data })).status, 400);
    }
    assert.equal((await request(owner.cookie, path, "POST", { data: "A".repeat(4_200_000) })).status, 413);
    const large = Buffer.concat([png, Buffer.alloc(2_400_000)]);
    assert.equal((await request(owner.cookie, path, "POST", { data: large.toString("base64") })).status, 201);
    const wide = await sharp({ create: { width: 6001, height: 1, channels: 3, background: "#fff" } }).png().toBuffer();
    assert.equal((await request(owner.cookie, path, "POST", { data: wide.toString("base64") })).status, 400);
  });

  await t.test("uploads are decoded, normalized and private until referenced", async () => {
    const uploaded = await request(owner.cookie, path, "POST", { data: png.toString("base64") });
    assert.equal(uploaded.status, 201);
    const { id, url, width, height } = await uploaded.json();
    assert.match(url, new RegExp(`^/api/blog-images/${id}$`));
    assert.equal(width, 32);
    assert.equal(height, 16);

    const own = await request(owner.cookie, `/blog-images/${id}`);
    assert.equal(own.status, 200);
    assert.equal(own.headers.get("content-type"), "image/webp");
    assert.match(own.headers.get("cache-control") ?? "", /no-store/);
    const bytes = Buffer.from(await own.arrayBuffer());
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.equal((await request(other.cookie, `/blog-images/${id}`)).status, 404);
    assert.equal((await request("", `/blog-images/${id}`)).status, 404);
  });

  await t.test("concurrent uploads cannot take the last daily slot twice", async () => {
    await db.blogImage.createMany({ data: Array.from({ length: 99 }, () => ({
      authorId: other.id, data: Buffer.from("fixture"), width: 1, height: 1,
    })) });
    const results = await Promise.all([1, 2].map(() => request(other.cookie, path, "POST", { data: png.toString("base64") })));
    assert.deepEqual(results.map(result => result.status).sort(), [201, 429]);
  });

  await t.test("unreferenced uploads older than seven days are pruned", async () => {
    const orphan = await db.blogImage.create({ data: {
      authorId: owner.id, mimeType: "image/webp", data: Buffer.from("old"), width: 1, height: 1,
      createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
    } });
    await pruneUnreferenced(db);
    assert.equal(await db.blogImage.findUnique({ where: { id: orphan.id } }), null);
  });
});

// Shared set-up of the Drive AI tests (spec 017 T10, T11): a connected Drive of a fake Google, a
// manager and a plain Huynh trưởng, and the folders they open on the web.
import type pg from "pg";
import { vi } from "vitest";
import { encryptToken } from "../src/drive-crypto";
import { call, env, FakeAi, loginAs } from "./fake-ai";
import { FakeDrive } from "./fake-drive";
import { seedLeader, seedUnit } from "./helpers";

export const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(5)));
Object.assign(env, { DRIVE_TOKEN_KEY: KEY, GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "sec" });

export async function connectDrive(owner: pg.Client, drive: FakeDrive, unit: number) {
  const root = drive.ensureFolderRaw(`Aolam/${unit}`);
  const enc = await encryptToken(KEY, unit, 1, "refresh-1");
  await owner.query(
    `insert into drive_connection (unit_id, email, token_enc, key_version, status, root_folder_id)
     values ($1, 'shared@gmail.com', $2, 1, 'ok', $3)`,
    [unit, enc, root],
  );
}

export type World = {
  drive: FakeDrive;
  unit: number;
  other: number;
  mgr: string;
  plain: string;
  /** AI tokens: full scope for the manager and for the plain leader. */
  mgrToken: string;
  plainToken: string;
  /** Folder ids opened through the web (Khác, Sao lưu). */
  khac: number;
  saoLuu: number;
};

export async function world(owner: pg.Client): Promise<World> {
  await owner.query(`delete from ai_client`);
  await owner.query(`delete from session`);
  const drive = new FakeDrive();
  drive.refreshTokens = new Set(["refresh-1"]);
  vi.stubGlobal("fetch", drive.fetch);
  const unit = await seedUnit(owner, "Đơn vị A");
  const other = await seedUnit(owner, "Đơn vị B");
  await seedLeader(owner, unit, "mgr@example.com", { name: "Quản Lý", positions: ["secretary"] });
  await seedLeader(owner, unit, "plain@example.com", { name: "Huynh Trưởng" });
  await connectDrive(owner, drive, unit);
  const mgr = await loginAs("mgr@example.com");
  const plain = await loginAs("plain@example.com");
  const open = async (path: string, cookie: string) =>
    Number(
      (
        (await call(`/don-vi/${unit}/tep${path}`, { headers: { cookie } })).headers.get(
          "location",
        ) as string
      )
        .split("/")
        .pop(),
    );
  const khac = await open("/di/unit/khac", plain);
  const saoLuu = await open("/di/unit/sao_luu", mgr);
  const scope = { files: "write" } as const;
  const mgrToken = (await (await new FakeAi().register()).connect(mgr, unit, scope)).access_token;
  const plainToken = (await (await new FakeAi("ChatGPT").register()).connect(plain, unit, scope))
    .access_token;
  return { drive, unit, other, mgr, plain, mgrToken, plainToken, khac, saoLuu };
}

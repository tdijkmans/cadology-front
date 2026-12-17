import { build } from "esbuild";
import { mkdir, copyFile, writeFile } from "node:fs/promises";
const dir = "../dist/function/packages/default/Cadology-Serverless";
await mkdir(dir, { recursive: true });
await copyFile("../functions/project.yml", "../dist/function/project.yml");
await writeFile(
  dir + "/package.json",
  JSON.stringify({
    name: "cadology",
    private: true,
    type: "module",
    main: "index.js",
  }),
);
await build({
  entryPoints: ["../functions/packages/default/Cadology-Serverless/index.js"],
  outfile: dir + "/index.js",
  platform: "node",
  target: "node24",
  format: "esm",
  bundle: true,
  banner: {
    js: "import {createRequire} from 'node:module'; const require=createRequire(import.meta.url);",
  },
});
const { main } = await import(dir + "/index.js");
if ((await main()).body.service !== "Cadology")
  throw Error("Bundle smoke test failed");

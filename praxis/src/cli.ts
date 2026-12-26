import { runCli } from "./control-plane/cli";

process.exitCode = await runCli(process.argv.slice(2));

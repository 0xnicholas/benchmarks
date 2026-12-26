import commonSchema from "../../../contracts/manifest/v1/common.schema.json";
import commonConfigSchema from "../../../contracts/manifest/v1/common-config.schema.json";
import candidateSchema from "../../../contracts/manifest/v1/candidate.schema.json";
import evidenceContractSchema from "../../../contracts/manifest/v1/evidence-schema.schema.json";
import manifestSchema from "../../../contracts/manifest/v1/manifest.schema.json";
import priceSnapshotSchema from "../../../contracts/manifest/v1/price-snapshot.schema.json";
import scorerSchema from "../../../contracts/manifest/v1/scorer.schema.json";
import statisticalPlanSchema from "../../../contracts/manifest/v1/statistical-plan.schema.json";
import taskSetSchema from "../../../contracts/manifest/v1/task-set.schema.json";
import worldSchema from "../../../contracts/manifest/v1/world.schema.json";
import Ajv2020 from "ajv/dist/2020.js";
import type { ErrorObject, ValidateFunction } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import type { Issue } from "./issues";
import type { EvaluationManifest } from "./types";

const componentSchemas = [
  commonSchema,
  taskSetSchema,
  worldSchema,
  commonConfigSchema,
  candidateSchema,
  scorerSchema,
  statisticalPlanSchema,
  priceSnapshotSchema,
  evidenceContractSchema,
];

const validator = createManifestValidator();

function createManifestValidator(): ValidateFunction<EvaluationManifest> {
  const ajv = new Ajv2020({ strict: true, allErrors: true, ownProperties: true });
  addFormats(ajv);
  ajv.addSchema(componentSchemas);
  return ajv.compile(manifestSchema);
}

export function conformsToManifestSchema(document: unknown): document is EvaluationManifest {
  return validator(document);
}

export function schemaIssues(): readonly Issue[] {
  return (validator.errors ?? []).map(toIssue);
}

function toIssue(error: ErrorObject): Issue {
  const schemaVersion = isSchemaVersionPath(error.instancePath);
  const unsupported = schemaVersion && (error.keyword === "const" || error.keyword === "type");
  return {
    code: unsupported ? "UNSUPPORTED_SCHEMA_VERSION" : "SCHEMA_INVALID",
    path: error.instancePath,
    message: describe(error),
  };
}

function isSchemaVersionPath(instancePath: string): boolean {
  return instancePath === "/schema_version" || instancePath.endsWith("/schema_version");
}

function describe(error: ErrorObject): string {
  const params = error.params as Record<string, unknown>;
  switch (error.keyword) {
    case "additionalProperties":
      return `unknown field "${String(params.additionalProperty)}"`;
    case "required":
      return `missing required field "${String(params.missingProperty)}"`;
    case "const":
      return isSchemaVersionPath(error.instancePath)
        ? `unsupported schema_version ${JSON.stringify(error.data)}`
        : `must equal ${JSON.stringify(params.allowedValue)}`;
    case "enum":
      return `must be one of ${JSON.stringify(params.allowedValues)}`;
    case "pattern":
      return `must match ${String(params.pattern)}`;
    case "format":
      return `must be a valid ${String(params.format)}`;
    default:
      return error.message || "is invalid";
  }
}

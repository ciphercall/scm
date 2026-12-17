import assert from "node:assert/strict";
import {
  describeError,
  getFieldErrors,
  humanizeDataType,
  ERROR_KINDS,
} from "../../src/lib/errorEnvelope.js";

// A validation failure must surface the first field message, not the status line.
{
  const error = {
    response: {
      status: 422,
      data: {
        success: false,
        code: "VALIDATION_FAILED",
        message: "The submitted data is invalid.",
        errors: { password: ["The password field must be at least 8 characters."] },
      },
      headers: {},
    },
  };
  const d = describeError(error);
  assert.equal(d.kind, ERROR_KINDS.VALIDATION);
  assert.equal(d.message, "The password field must be at least 8 characters.");
  assert.deepEqual(getFieldErrors(error), {
    password: ["The password field must be at least 8 characters."],
  });
}

// Wrong credentials must say so — and must never look like a network problem.
{
  const error = {
    response: {
      status: 401,
      data: { success: false, code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." },
      headers: {},
    },
  };
  const d = describeError(error);
  assert.equal(d.kind, ERROR_KINDS.AUTH);
  assert.equal(d.message, "Email or password is incorrect.");
  assert.equal(d.status, 401);
}

// A session expiry uses the backend sentence.
{
  const d = describeError({
    response: { status: 401, data: { code: "TOKEN_EXPIRED", message: "Your session has expired. Please sign in again." }, headers: {} },
  });
  assert.equal(d.message, "Your session has expired. Please sign in again.");
}

// A storage-link failure must be classified as storage, not validation.
{
  const d = describeError({
    response: {
      status: 507,
      data: { code: "STORAGE_UNLINKED", message: "File storage is not linked on the server. Please contact support (storage:health)." },
      headers: {},
    },
  });
  assert.equal(d.kind, ERROR_KINDS.STORAGE);
  assert.match(d.message, /storage is not linked/i);
}

// A 500 must never leak axios' own text and must carry the backend message + ref.
{
  const d = describeError({
    response: {
      status: 500,
      data: { success: false, code: "SERVER_ERROR", message: "Something went wrong on our side.", request_id: "abcdef123456" },
      headers: {},
    },
  });
  assert.equal(d.kind, ERROR_KINDS.SERVER);
  assert.match(d.message, /Something went wrong on our side/);
  assert.match(d.message, /ref: abcdef12/);
  assert.doesNotMatch(d.message, /status code/);
}

// No response + offline -> "You are offline".
{
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
  const d = describeError({ message: "Network Error", config: { baseURL: "https://scm.ciphercall.dev" } });
  assert.equal(d.kind, ERROR_KINDS.OFFLINE);
  assert.match(d.message, /offline/i);
  Object.defineProperty(globalThis, "navigator", { value: originalNavigator, configurable: true });
}

// No response + online -> CORS/unreachable, never "invalid credentials".
{
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
  const d = describeError({ message: "Network Error", config: { baseURL: "https://scm.ciphercall.dev" } });
  assert.equal(d.kind, ERROR_KINDS.UNREACHABLE);
  assert.match(d.message, /Cannot reach the server/);
  assert.match(d.message, /scm\.ciphercall\.dev/);
  Object.defineProperty(globalThis, "navigator", { value: originalNavigator, configurable: true });
}

// Internal keys are humanised for toasts.
assert.equal(humanizeDataType("vendorCapability"), "vendor capability");
assert.equal(humanizeDataType("qcpara"), "qcpara");

console.log("errorEnvelope.test.mjs: all assertions passed");

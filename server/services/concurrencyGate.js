import { getServerConfig } from "../config/env.js";

export class ServiceOverloadedError extends Error {
  constructor(service) {
    super(`${service} is busy. Please retry shortly.`);
    this.name = "ServiceOverloadedError";
    this.status = 503;
    this.code = "SERVICE_OVERLOADED";
  }
}

export const createConcurrencyGate = (maxConcurrent, service) => {
  let active = 0;
  return {
    get active() { return active; },
    async run(operation) {
      if (active >= maxConcurrent) throw new ServiceOverloadedError(service);
      active += 1;
      try { return await operation(); }
      finally { active -= 1; }
    },
  };
};

const concurrency = getServerConfig().concurrency;
export const reviewConcurrency = createConcurrencyGate(concurrency.reviews, "AI review service");
export const syntaxConcurrency = createConcurrencyGate(concurrency.syntax, "Syntax validation service");


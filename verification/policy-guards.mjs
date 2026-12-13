import { createApp, getDefaultConfig, mergeConfig } from '../dist/index.js';

function rejected(fn) {
  try {
    fn();
    return false;
  } catch (error) {
    return /policyVersion.*1/.test(error.message);
  }
}
const app = createApp({
  config: { ...getDefaultConfig(), policyVersion: 1 },
  logger: () => {},
});
const post = async (config) =>
  (
    await app.request('/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tools: [], config }),
    })
  ).status;
console.log(
  JSON.stringify({
    policyString: rejected(() => mergeConfig({ policyVersion: '1' })),
    policyBase: rejected(() =>
      createApp({ config: { ...getDefaultConfig(), policyVersion: 2 } })
    ),
    policyRequest: (await post({ policyVersion: 2 })) === 400,
    policyLLM: (await post({ policyVersion: 1, llm: null })) === 400,
    policyControl: (await post({ policyVersion: 1 })) === 200,
  })
);

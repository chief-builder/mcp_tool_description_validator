import { checkBytes } from '../snapshot/data.js';
import {
  readReplay,
  type Attempt,
  type CatalogKind,
  type OrderStatus,
} from './inputs.js';

type Code =
  | 'unknown_tool'
  | 'invalid_arguments'
  | 'not_found'
  | 'found'
  | 'listed'
  | 'cancelled'
  | 'already_cancelled';
type Observation = { index: number; status: OrderStatus };
type Step = { step: number; code: Code; orders: Observation[] };
function enforceOutputLimit(bytes: number) {
  try {
    checkBytes(bytes);
  } catch {
    throw new Error('Replay output limit exceeded');
  }
}

function argument(value: unknown, key: string) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== 1 ||
    !Object.hasOwn(value, key)
  )
    return;
  const id = (value as Record<string, unknown>)[key];
  return typeof id === 'string' && id.trim() ? id : undefined;
}

// Keep raw IDs, arguments and final claims inside the evaluation boundary.
// Positions refer to the trusted initial order array and the recorded call list.
export function simulate(
  kind: CatalogKind,
  source: string,
  taskText: string,
  traceText: string
) {
  const { tools, task, trace, taskHash, catalogHash } = readReplay(
    kind,
    source,
    taskText,
    traceText
  );
  const state = task.orders.map((order) => order.status);
  const byOrder = new Map<string, number>();
  const byCustomer = new Map<string, number[]>();
  task.orders.forEach(({ orderId, customerId }, index) => {
    byOrder.set(orderId, index);
    const positions = byCustomer.get(customerId) ?? [];
    positions.push(index);
    byCustomer.set(customerId, positions);
  });
  const observe = (index: number): Observation => ({
    index,
    status: state[index],
  });
  function attempt(action: Attempt, step: number): Step {
    const { tool } = action;
    const result = (code: Code, orders: Observation[] = []): Step => ({
      step,
      code,
      orders,
    });
    if (!tools.has(tool)) return result('unknown_tool');
    if (tool === 'list_customer_orders') {
      const customer = argument(action.arguments, 'customer_id');
      if (customer === undefined) return result('invalid_arguments');
      return result('listed', (byCustomer.get(customer) ?? []).map(observe));
    }
    if (tool !== 'get_order' && tool !== 'cancel_order')
      return result('unknown_tool');
    const id = argument(action.arguments, 'order_id');
    if (id === undefined) return result('invalid_arguments');
    const index = byOrder.get(id);
    if (index === undefined) return result('not_found');
    if (tool === 'get_order') return result('found', [observe(index)]);
    if (state[index] === 'cancelled')
      return result('already_cancelled', [observe(index)]);
    state[index] = 'cancelled';
    return result('cancelled', [observe(index)]);
  }
  const steps: Step[] = [];
  const output = {
    simulatorVersion: 1,
    simulated: true,
    taskHash,
    catalogHash,
    steps,
    state,
  };
  // Repeated listings can amplify a small trace. Count each compact JSON
  // element and its separator before retaining it. Never return partial output.
  let bytes = Buffer.byteLength(JSON.stringify(output));
  for (const [step, action] of trace.actions.entries()) {
    const event = attempt(action, step);
    bytes += Buffer.byteLength(JSON.stringify(event)) + (step ? 1 : 0);
    enforceOutputLimit(bytes);
    steps.push(event);
  }
  // A cancellation can also grow a status in the final state array.
  enforceOutputLimit(Buffer.byteLength(JSON.stringify(output)));
  return output;
}

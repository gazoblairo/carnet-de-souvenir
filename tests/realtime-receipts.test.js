const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'realtime.js'), 'utf8');

function createRealtimeHarness() {
  const channels = [];
  const timers = new Map();
  let nextTimerId = 0;
  const window = {
    addEventListener() {},
    removeEventListener() {},
    setTimeout(callback) {
      const id = ++nextTimerId;
      timers.set(id, callback);
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    supabaseClient: {
      channel(name) {
        const channel = {
          name,
          handlers: [],
          unsubscribed: false,
          on(event, filter, callback) {
            this.handlers.push({ event, filter, callback });
            return this;
          },
          subscribe(callback) {
            this.statusCallback = callback;
            callback('SUBSCRIBED');
            return this;
          },
          async unsubscribe() { this.unsubscribed = true; }
        };
        channels.push(channel);
        return channel;
      }
    }
  };
  vm.runInNewContext(source, {
    window,
    console: { log() {}, debug() {}, warn() {}, error() {} },
    Promise,
    Set,
    Map
  });
  return { window, channels, timers };
}

test('les reçus utilisent un canal Realtime indépendant du canal de messages', async () => {
  const harness = createRealtimeHarness();
  let messageEvents = 0;
  let deletionEvents = 0;
  let receiptEvents = 0;

  await harness.window.RealtimeModule.subscribeToConversation('conversation-a', payload => {
    if (payload.table === 'conversation_deletion_requests') deletionEvents += 1;
    else messageEvents += 1;
  });
  await harness.window.RealtimeModule.subscribeToMessageReceipts('conversation-a', () => { receiptEvents += 1; });

  const [messages, receipts] = harness.channels;
  assert.equal(messages.handlers[0].filter.table, 'messages');
  assert.equal(messages.handlers[1].filter.table, 'conversation_deletion_requests');
  assert.equal(receipts.handlers[0].filter.table, 'message_receipts');
  messages.handlers[0].callback({ eventType: 'INSERT', new: {} });
  messages.handlers[1].callback({ eventType: 'UPDATE', table: 'conversation_deletion_requests', new: {} });
  receipts.handlers[0].callback({ eventType: 'INSERT', new: {} });
  assert.equal(messageEvents, 1);
  assert.equal(deletionEvents, 1);
  assert.equal(receiptEvents, 1);

  receipts.statusCallback('CHANNEL_ERROR');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(messages.unsubscribed, false);
  assert.equal(receipts.unsubscribed, true);

  await harness.window.RealtimeModule.unsubscribe();
  assert.equal(messages.unsubscribed, true);
});

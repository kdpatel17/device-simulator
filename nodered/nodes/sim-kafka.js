'use strict';
// Two small Node-RED nodes on top of kafkajs: "sim-kafka-out" and "sim-kafka-in".
module.exports = function (RED) {
  const { Kafka, logLevel } = require('kafkajs');
  const TOPICS = ['sim.telemetry', 'sim.commands', 'sim.acks'];

  function client(id) {
    const brokers = (process.env.KAFKA_BROKERS || 'localhost:9092').split(',');
    return new Kafka({ clientId: `simulator-${id}`, brokers, logLevel: logLevel.NOTHING });
  }

  async function ensureTopics(kafka) {
    const admin = kafka.admin();
    await admin.connect();
    try { await admin.createTopics({ topics: TOPICS.map(topic => ({ topic, numPartitions: 1 })), waitForLeaders: true }); }
    finally { await admin.disconnect(); }
  }

  // Keep trying until Kafka is up, without ever stopping Node-RED.
  function connectLoop(node, start) {
    let closed = false, timer;
    const attempt = async () => {
      try { await start(); if (!closed) node.status({ fill: 'green', shape: 'dot', text: 'connected' }); }
      catch (err) {
        node.status({ fill: 'yellow', shape: 'ring', text: 'retrying' });
        node.warn(`Kafka not ready: ${err.message}`);
        if (!closed) timer = setTimeout(attempt, 3000);
      }
    };
    attempt();
    return () => { closed = true; clearTimeout(timer); };
  }

  function KafkaOut(config) {
    RED.nodes.createNode(this, config);
    const node = this, kafka = client(node.id), producer = kafka.producer();
    let ready = false;
    const stop = connectLoop(node, async () => { await ensureTopics(kafka); await producer.connect(); ready = true; });
    node.on('input', async (msg, send, done) => {
      if (!ready) return done();            // drop while Kafka is unavailable
      try {
        await producer.send({ topic: msg.topic, messages: [{ key: msg.key, value: JSON.stringify(msg.payload) }] });
        done();
      } catch (err) { done(err); }
    });
    node.on('close', async done => { stop(); await producer.disconnect().catch(() => {}); done(); });
  }

  function KafkaIn(config) {
    RED.nodes.createNode(this, config);
    const node = this, kafka = client(node.id);
    let consumer;
    const stop = connectLoop(node, async () => {
      await ensureTopics(kafka);
      consumer = kafka.consumer({ groupId: config.group || 'simulator' });
      await consumer.connect();
      await consumer.subscribe({ topics: [config.topic] });
      await consumer.run({ eachMessage: async ({ message }) => {
        node.send({ payload: message.value ? message.value.toString() : '' });
      } });
    });
    node.on('close', async done => { stop(); if (consumer) await consumer.disconnect().catch(() => {}); done(); });
  }

  RED.nodes.registerType('sim-kafka-out', KafkaOut);
  RED.nodes.registerType('sim-kafka-in', KafkaIn);
};

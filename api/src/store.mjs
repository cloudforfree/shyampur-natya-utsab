// Two stores with the same five methods: DynamoDB on AWS, memory for tests and local preview.
export const memoryStore = () => {
  const m = new Map(); const k = (pk, sk) => `${pk}\u0000${sk}`;
  return {
    async get(pk, sk) { return structuredClone(m.get(k(pk, sk))) ?? null; },
    async put(item, { onlyNew = false } = {}) { const key = k(item.pk, item.sk); if (onlyNew && m.has(key)) return false; m.set(key, structuredClone(item)); return true; },
    async del(pk, sk) { return m.delete(k(pk, sk)); }, // true if it was there
    async list(pk) { return [...m.values()].filter((i) => i.pk === pk).sort((a, b) => (a.sk < b.sk ? -1 : 1)).map((i) => structuredClone(i)); },
    async add(pk, sk, field, by, ttl) { const key = k(pk, sk); const i = m.get(key) ?? { pk, sk }; i[field] = (i[field] ?? 0) + by; if (ttl) i.ttl = ttl; m.set(key, i); return i[field]; },
  };
};

export const dynamoStore = async (TableName) => {
  const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb');
  const { DynamoDBDocumentClient, GetCommand, PutCommand, DeleteCommand, QueryCommand, UpdateCommand } = await import('@aws-sdk/lib-dynamodb');
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
  return {
    async get(pk, sk) { return (await db.send(new GetCommand({ TableName, Key: { pk, sk } }))).Item ?? null; },
    async put(Item, { onlyNew = false } = {}) {
      try { await db.send(new PutCommand({ TableName, Item, ...(onlyNew && { ConditionExpression: 'attribute_not_exists(pk)' }) })); return true; }
      catch (e) { if (e.name === 'ConditionalCheckFailedException') return false; throw e; }
    },
    async del(pk, sk) { return !!(await db.send(new DeleteCommand({ TableName, Key: { pk, sk }, ReturnValues: 'ALL_OLD' }))).Attributes; },
    async list(pk) {
      const out = []; let ExclusiveStartKey;
      do {
        const r = await db.send(new QueryCommand({ TableName, KeyConditionExpression: 'pk = :p', ExpressionAttributeValues: { ':p': pk }, ExclusiveStartKey }));
        out.push(...r.Items); ExclusiveStartKey = r.LastEvaluatedKey;
      } while (ExclusiveStartKey);
      return out;
    },
    async add(pk, sk, field, by, ttl) {
      const r = await db.send(new UpdateCommand({ TableName, Key: { pk, sk }, ReturnValues: 'UPDATED_NEW',
        UpdateExpression: `ADD #f :n${ttl ? ' SET #t = :t' : ''}`, ExpressionAttributeNames: { '#f': field, ...(ttl && { '#t': 'ttl' }) },
        ExpressionAttributeValues: { ':n': by, ...(ttl && { ':t': ttl }) } }));
      return r.Attributes[field];
    },
  };
};

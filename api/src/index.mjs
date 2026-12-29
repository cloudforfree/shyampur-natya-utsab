// AWS entry point: connects app.mjs to DynamoDB, S3, Cognito and the test-site switch.
import { createApp } from './app.mjs';
import { presignPut } from './presign.mjs';
import { dynamoStore } from './store.mjs';
import { cognitoAuth } from './auth.mjs';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { CognitoIdentityProviderClient, AdminCreateUserCommand, AdminAddUserToGroupCommand, AdminDeleteUserCommand, AdminGetUserCommand, AdminRemoveUserFromGroupCommand, AdminUserGlobalSignOutCommand, AdminListGroupsForUserCommand, ListUsersInGroupCommand } from '@aws-sdk/client-cognito-identity-provider';
import { SNSClient, ConfirmSubscriptionCommand, ListSubscriptionsByTopicCommand, PublishCommand, SubscribeCommand, UnsubscribeCommand } from '@aws-sdk/client-sns';
import { LambdaClient, InvokeCommand } from '@aws-sdk/client-lambda';

const { TABLE, MEDIA_BUCKET, USER_POOL_ID: UserPoolId, CLIENT_ID, ENVIRONMENT, AWS_REGION, TEST_SWITCH, ORIGIN_KEY, TOPIC: TopicArn } = process.env;
const s3 = new S3Client({}); const idp = new CognitoIdentityProviderClient({}); const lambda = new LambdaClient({});

const inGroup = async (GroupName) => {
  const out = []; let NextToken;
  do { const x = await idp.send(new ListUsersInGroupCommand({ UserPoolId, GroupName, NextToken })); out.push(...x.Users); NextToken = x.NextToken; } while (NextToken);
  return out.map((u) => ({ email: u.Attributes.find((a) => a.Name === 'email')?.Value, waiting: u.UserStatus === 'FORCE_CHANGE_PASSWORD', superadmin: GroupName === 'superadmin' }));
};
const people = {
  list: async () => [...await inGroup('superadmin'), ...await inGroup('admin')],
  invite: async (email) => {
    const create = () => idp.send(new AdminCreateUserCommand({ UserPoolId, Username: email, DesiredDeliveryMediums: ['EMAIL'], UserAttributes: [{ Name: 'email', Value: email }, { Name: 'email_verified', Value: 'true' }] }));
    try { await create(); } catch (e) {
      if (e.name !== 'UsernameExistsException') throw e;
      // Someone may have signed up with this address without proving it is theirs. Start that account afresh, so they never become an admin.
      const u = await idp.send(new AdminGetUserCommand({ UserPoolId, Username: email }));
      if (u.UserStatus === 'UNCONFIRMED') { await idp.send(new AdminDeleteUserCommand({ UserPoolId, Username: email })); await create(); }
    }
    await idp.send(new AdminAddUserToGroupCommand({ UserPoolId, Username: email, GroupName: 'admin' }));
  },
  remove: async (email) => {
    const { Groups } = await idp.send(new AdminListGroupsForUserCommand({ UserPoolId, Username: email }));
    if (Groups.some((g) => g.GroupName === 'superadmin')) return;
    // They keep an ordinary account, with their own requests and comments.
    await idp.send(new AdminRemoveUserFromGroupCommand({ UserPoolId, Username: email, GroupName: 'admin' }));
    await idp.send(new AdminUserGlobalSignOutCommand({ UserPoolId, Username: email }));
  },
};
const quick = { requestHandler: { requestTimeout: 4000, connectionTimeout: 2000 }, maxAttempts: 2 }; const sns = new SNSClient(quick);
const notify = {
  list: async () => {
    const out = []; let NextToken;
    do { const x = await sns.send(new ListSubscriptionsByTopicCommand({ TopicArn, NextToken })); out.push(...x.Subscriptions); NextToken = x.NextToken; } while (NextToken);
    return out.filter((s) => s.Protocol === 'email' && s.SubscriptionArn !== 'Deleted').map((s) => ({ email: s.Endpoint.toLowerCase(), id: s.SubscriptionArn, state: s.SubscriptionArn.startsWith('arn:') ? 'on' : 'waiting' }));
  },
  add: (Endpoint) => sns.send(new SubscribeCommand({ TopicArn, Protocol: 'email', Endpoint })),
  confirm: (Token) => sns.send(new ConfirmSubscriptionCommand({ TopicArn, Token, AuthenticateOnUnsubscribe: 'true' })), // then a mail program cannot unsubscribe by itself
  remove: (SubscriptionArn) => sns.send(new UnsubscribeCommand({ SubscriptionArn })),
  send: (Subject, Message) => sns.send(new PublishCommand({ TopicArn, Subject, Message })),
};
const media = {
  save: (Key, Body, ContentType) => s3.send(new PutObjectCommand({ Bucket: MEDIA_BUCKET, Key, Body, ContentType, CacheControl: 'public, max-age=31536000, immutable' })),
  place: async (key, type, size) => presignPut({ bucket: MEDIA_BUCKET, region: AWS_REGION, key, type, size, credentials: await s3.config.credentials() }),
  remove: (path) => s3.send(new DeleteObjectCommand({ Bucket: MEDIA_BUCKET, Key: path.slice(1) })),
};
const callSwitch = async (payload) => {
  const x = await lambda.send(new InvokeCommand({ FunctionName: TEST_SWITCH, Payload: JSON.stringify(payload) }));
  if (x.FunctionError) throw new Error('test switch failed'); return JSON.parse(Buffer.from(x.Payload).toString());
};
const testSite = TEST_SWITCH ? {
  get: async () => { try { return (await callSwitch({})).on; } catch { return null; } }, // null: no test site yet
  set: (on) => callSwitch({ set: on }),
} : null;

const app = createApp({ store: await dynamoStore(TABLE), auth: cognitoAuth({ region: AWS_REGION, poolId: UserPoolId, clientId: CLIENT_ID }), media, people, notify, testSite,
  config: { environment: ENVIRONMENT, region: AWS_REGION, clientId: CLIENT_ID, table: TABLE, authUrl: `https://cognito-idp.${AWS_REGION}.amazonaws.com/` } });

export const handler = async (event) => {
  // Only CloudFront knows this key, so nobody can skip it and fake their address.
  if (event.headers['x-origin-key'] !== ORIGIN_KEY) return { statusCode: 403, body: '' };
  // "…, visitor, CloudFront": the visitor is second from the end.
  const chain = (event.headers['x-forwarded-for'] ?? '').split(',').map((v) => v.trim()); const ip = chain.at(-2) ?? chain.at(-1);
  const body = event.body && event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body;
  const out = await app({ method: event.requestContext.http.method, path: event.rawPath.replace(/^\/api(?=\/)/, ''), headers: event.headers, body, ip });
  return { statusCode: out.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, body: JSON.stringify(out.body) };
};

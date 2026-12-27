import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createElement, Fragment } from 'react';

import { TermsScreen } from '../legal/index.ts';
import { noContent, refusal, openScreen, smallBrowser } from '../testing/index.ts';
import {
  ConfirmEmailScreen,
  ForgotPasswordScreen,
  ResetPasswordScreen,
  SignInScreen,
  SignOutButton,
  SignUpScreen,
} from './index.ts';

const EMAIL = 'ada@example.test';
const PASSWORD = 'correct horse';

test('signing in keeps the token the server gives', async () => {
  const reply = Response.json({ token: 'token-1', expires_at_ms: 1 });
  const { type, press, requests, session } = await openScreen(createElement(SignInScreen), {
    replies: [reply],
  });
  await type('Email address', ` ${EMAIL.toUpperCase()} `);
  await type('Password', PASSWORD);
  await press('Sign in');

  assert.deepEqual(requests, [
    {
      method: 'POST',
      url: 'https://example.test/api/sign-in',
      token: null,
      body: { email: EMAIL, password: PASSWORD },
    },
  ]);
  assert.equal(session.getToken(), 'token-1');
});

test('a refused sign-in leaves the device signed out', async () => {
  const { text, type, press, session } = await openScreen(createElement(SignInScreen), {
    replies: [refusal(401, 'No account has that email and password.')],
  });
  await type('Email address', EMAIL);
  await type('Password', PASSWORD);
  await press('Sign in');
  assert.ok(text().includes('No account has that email and password.'));
  assert.equal(session.getStatus(), 'signed_out');
});

test('signing up sends the address and password, then says to check the mail', async () => {
  const { text, type, press, requests, visited } = await openScreen(createElement(SignUpScreen), {
    replies: [noContent()],
  });
  assert.ok(text().includes('Privacy policy') && text().includes('Terms of use'));
  await type('Email address', EMAIL);
  await type('Password (at least 10 characters)', PASSWORD);
  await press('Create account');

  assert.equal(requests[0]?.url, 'https://example.test/api/sign-up');
  assert.deepEqual(requests[0]?.body, { email: EMAIL, password: PASSWORD });
  assert.deepEqual(visited, ['replace /check-your-email']);
});

for (const { screen, label } of [
  { screen: SignInScreen, label: 'Sign in with Google' },
  { screen: SignUpScreen, label: 'Sign up with Google' },
]) {
  test(`${screen.name} says beside the Google button what the terms say of an account`, async () => {
    const terms = await openScreen(createElement(TermsScreen));
    const agreement = terms.text().match(/By creating an account[^.]*to them\./)?.[0];
    assert.ok(agreement, 'the sentence of the terms about creating an account');
    const { text, catchUp } = await openScreen(createElement(screen), {
      browser: smallBrowser(),
      replies: [Response.json({ client_id: '1234567890-abc123.apps.googleusercontent.com' })],
    });
    const line = agreement.replace('them', 'the terms of use');
    // The answer that draws the button can arrive after the screen has opened.
    await catchUp();
    assert.ok(text().includes(label), text());
    assert.ok(text().includes(`${line} Privacy policy`), text());
  });
}

test('the sign-up screen says, above the links, what the terms say of an account', async () => {
  const terms = await openScreen(createElement(TermsScreen));
  const agreement = terms.text().match(/By creating an account[^.]*to them\./)?.[0];
  assert.ok(agreement, 'the sentence of the terms about creating an account');
  const { text } = await openScreen(createElement(SignUpScreen));
  const line = agreement.replace('them', 'the terms of use');
  assert.ok(text().includes(`${line} Privacy policy`), text());
});

test('the sign-in screen says, above the links, what the terms say of an account', async () => {
  const terms = await openScreen(createElement(TermsScreen));
  const agreement = terms.text().match(/By creating an account[^.]*to them\./)?.[0];
  assert.ok(agreement, 'the sentence of the terms about creating an account');
  const { text } = await openScreen(createElement(SignInScreen));
  const line = agreement.replace('them', 'the terms of use');
  assert.ok(text().includes(`${line} Privacy policy`), text());
});

test('a refused sign-up stays on its screen', async () => {
  const { type, press, visited } = await openScreen(createElement(SignUpScreen), {
    replies: [refusal(429, 'Too many attempts.')],
  });
  await type('Email address', EMAIL);
  await type('Password (at least 10 characters)', PASSWORD);
  await press('Create account');
  assert.deepEqual(visited, []);
});

for (const [email, password] of [
  ['ada', PASSWORD],
  [EMAIL, 'too short'],
] as const) {
  test(`signing up with ${email} and "${password}" sends nothing`, async () => {
    const { type, press, requests } = await openScreen(createElement(SignUpScreen));
    await type('Email address', email);
    await type('Password (at least 10 characters)', password);
    await press('Create account');
    assert.deepEqual(requests, []);
  });
}

test('a forgotten password asks for a link', async () => {
  const { type, press, requests, visited } = await openScreen(createElement(ForgotPasswordScreen), {
    replies: [noContent()],
  });
  await type('Email address', EMAIL);
  await press('Send the link');
  assert.equal(requests[0]?.url, 'https://example.test/api/password-reset');
  assert.deepEqual(requests[0]?.body, { email: EMAIL });
  assert.deepEqual(visited, ['push /check-your-email']);
});

test('confirming sends the token of the link in the body, and not before a press', async () => {
  const { press, requests } = await openScreen(createElement(ConfirmEmailScreen), {
    fragment: 'token=link-1',
    replies: [noContent()],
  });
  assert.deepEqual(requests, []);
  await press('Confirm my address');
  assert.deepEqual(requests, [
    {
      method: 'POST',
      url: 'https://example.test/api/sign-up/confirm',
      token: null,
      body: { token: 'link-1' },
    },
  ]);
});

test('a new password goes with the token of the link, and signs this device out', async () => {
  const { text, type, press, requests, session } = await openScreen(
    createElement(ResetPasswordScreen),
    {
      fragment: 'token=link-1',
      token: 'token-1',
      replies: [noContent(), noContent()],
    },
  );
  await type('New password (at least 10 characters)', PASSWORD);
  await press('Change my password');
  assert.deepEqual(requests, [
    {
      method: 'POST',
      url: 'https://example.test/api/password-reset/confirm',
      token: null,
      body: { token: 'link-1', password: PASSWORD },
    },
    {
      method: 'POST',
      url: 'https://example.test/api/sign-out',
      token: 'Bearer token-1',
      body: undefined,
    },
  ]);
  assert.equal(session.getStatus(), 'signed_out');
  assert.ok(text().includes('Your password is changed'));
});

for (const screen of [ConfirmEmailScreen, ResetPasswordScreen]) {
  for (const fragment of [undefined, '', 'token=']) {
    test(`${screen.name} at #${fragment} says the link is not complete`, async () => {
      const { text } = await openScreen(createElement(screen), { fragment });
      assert.ok(text().includes('This link is not complete'));
    });
  }
}

for (const [answer, reply] of [
  ['agrees', noContent()],
  ['is out of reach', new TypeError('Failed to fetch')],
] as const) {
  test(`signing out ends the session when the server ${answer}`, async () => {
    const { press, requests, session } = await openScreen(createElement(SignOutButton), {
      token: 'token-1',
      replies: [reply],
    });
    await press('Sign out');
    assert.equal(requests[0]?.url, 'https://example.test/api/sign-out');
    assert.equal(requests[0]?.token, 'Bearer token-1');
    assert.equal(session.getStatus(), 'signed_out');
  });
}

test('a sign-out made offline is sent when the next sign-in is answered', async () => {
  const offline = new TypeError('Failed to fetch');
  const signed_in = Response.json({ token: 'token-2', expires_at_ms: 1 });
  const screen = createElement(
    Fragment,
    null,
    createElement(SignOutButton),
    createElement(SignInScreen),
  );
  const { type, press, requests, session } = await openScreen(screen, {
    token: 'token-1',
    replies: [offline, signed_in, noContent()],
  });
  await press('Sign out');
  await type('Email address', EMAIL);
  await type('Password', PASSWORD);
  await press('Sign in');

  assert.deepEqual(
    requests.map(({ url, token }) => [url, token]),
    [
      ['https://example.test/api/sign-out', 'Bearer token-1'],
      ['https://example.test/api/sign-in', null],
      ['https://example.test/api/sign-out', 'Bearer token-1'],
    ],
  );
  assert.equal(session.getToken(), 'token-2');
});

for (const screen of [ConfirmEmailScreen, ResetPasswordScreen]) {
  test(`${screen.name} takes the token out of the address`, async () => {
    const { fragment, visited } = await openScreen(createElement(screen), {
      fragment: 'token=link-1',
    });
    assert.equal(fragment(), undefined);
    assert.deepEqual(visited, []);
  });
}

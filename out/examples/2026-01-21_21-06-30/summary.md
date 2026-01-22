# Test Summary
- Total: 1
- Passed: 0
- Failed: 1
- Skipped: 0

## Notes
- Example failure: should login successfully and redirect to app page → Error: [31mTimed out 5000ms waiting for [39m[2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m()[22m

Locator: getByText('Welcome')
Expected: visible
Received: <element(s) not found>
Call log:
[2m  - Expect "toBeVisible" with timeout 5000ms[22m
[2m  - waiting for getByText('Welcome')[22m


[90m   at [39m..\pages\LoginPage.ts:35

[0m [90m 33 |[39m
 [90m 34 |[39m   [36masync[39m expectWelcomeMessage(message[33m:[39m string) {
[31m[1m>[22m[39m[90m 35 |[39m     [36mawait[39m expect([36mthis[39m[33m.[39mpage[33m.[39mgetByText(message[33m,[39m { exact[33m:[39m [36mfalse[39m }))[33m.[39mtoBeVisible()[33m;[39m
 [90m    |[39m                                                                  [31m[1m^[22m[39m
 [90m 36 |[39m   }
 [90m 37 |[39m
 [90m 38 |[39m   [36masync[39m expectLoginError(errorMessage[33m:[39m string) {[0m
[2m    at LoginPage.expectWelcomeMessage (C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\pages\LoginPage.ts:35:66)[22m
[2m    at C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\tests\login.spec.ts:10:21[22m
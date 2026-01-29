# 🧪 Test Execution Summary

## Executive Overview
❌ **Test run failed** based on the Playwright report evidence.
- Primary failure: **should login successfully and redirect to app page**

## 📊 Test Results

| Metric | Value |
|---|---:|
| Total Tests | 9 |
| Passed | 1 |
| Failed | 8 |
| Skipped | 0 |

## ❌ Failed Test Details

**Test case:** `should login successfully and redirect to app page`
**Status:** Failed
**Tags/Project:** `chromium`

### 🔍 Evidence from Test Report

```
Error: Timed out 5000ms waiting for expect(locator).toBeVisible()

Locator: getByText('Welcome')
Expected: visible
Received: <element(s) not found>
Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByText('Welcome')


   at ..\pages\LoginPage.ts:35

  33 |
  34 |   async expectWelcomeMessage(message: string) {
> 35 |     await expect(this.page.getByText(message, { exact: false })).toBeVisible();
     |                                                                  ^
  36 |   }
  37 |
  38 |   async expectLoginError(errorMessage: string) {
    at LoginPage.expectWelcomeMessage (C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\pages\LoginPage.ts:35:66)
    at C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\tests\login.spec.ts:10:21
```

## 📝 Notes

- Example failure: should login successfully and redirect to app page → Error: Timed out 5000ms waiting for expect(locator).toBeVisible()

Locator: getByText('Welcome')
Expected: visible
Received: <element(s) not found>
Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByText('Welcome')


   at ..\pages\LoginPage.ts:35

  33 |
  34 |   async expectWelcomeMessage(message: string) {
> 35 |     await expect(this.page.getByText(message, { exact: false })).toBeVisible();
     |                                                                  ^
  36 |   }
  37 |
  38 |   async expectLoginError(errorMessage: string) {
    at LoginPage.expectWelcomeMessage (C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\pages\LoginPage.ts:35:66)
    at C:\Desenvolvimento\workspace\taskmanagerplus-tests\ui-tests\tests\login.spec.ts:10:21

> This summary is generated automatically and is intended to be evidence-first.
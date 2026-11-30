import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_DEVICE_NAME,
  isDefaultDeviceName,
  deviceNameFromClientType,
  deviceNameFromUserAgent,
  deviceNameFromPlatform,
  fallbackDeviceName,
} from '../lib/device-name.mjs'

test('only never-named devices accept an automatic fallback name', () => {
  assert.equal(DEFAULT_DEVICE_NAME, '未命名设备')
  assert.equal(isDefaultDeviceName(undefined), true)
  assert.equal(isDefaultDeviceName(''), true)
  assert.equal(isDefaultDeviceName('   '), true)
  assert.equal(isDefaultDeviceName('未命名设备'), true)
  assert.equal(isDefaultDeviceName('我的 iPhone'), false)
  assert.equal(isDefaultDeviceName('Whale Gateway Assistant'), false)
})

test('client type maps to a readable platform label', () => {
  assert.equal(deviceNameFromClientType('ascf'), '鸿蒙设备')
  assert.equal(deviceNameFromClientType('harmonyos'), '鸿蒙设备')
  assert.equal(deviceNameFromClientType('wechat'), '微信小程序')
  assert.equal(deviceNameFromClientType('ios'), 'iPhone')
  assert.equal(deviceNameFromClientType('android'), 'Android 手机')
  assert.equal(deviceNameFromClientType('desktop'), undefined)
  assert.equal(deviceNameFromClientType(undefined), undefined)
})

test('user agent fallback never invents a model it cannot see', () => {
  assert.equal(deviceNameFromUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)'), 'iPhone')
  assert.equal(deviceNameFromUserAgent('Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X)'), 'iPad')
  assert.equal(deviceNameFromUserAgent('Mozilla/5.0 (Linux; Android 15; HUAWEI) ArkWeb/4.1'), '鸿蒙设备')
  assert.equal(deviceNameFromUserAgent('Mozilla/5.0 (Linux; Android 15; Pixel 9)'), 'Android 手机')
  assert.equal(deviceNameFromUserAgent('Mozilla/5.0 (iPhone) MicroMessenger/8.0.50'), 'iPhone')
  assert.equal(deviceNameFromUserAgent(''), undefined)
  assert.equal(deviceNameFromUserAgent('curl/8.7.1'), undefined)
})

test('connector platform and fallback priority', () => {
  assert.equal(deviceNameFromPlatform('harmonyos'), '鸿蒙设备')
  assert.equal(deviceNameFromPlatform('ios'), 'iPhone')
  assert.equal(deviceNameFromPlatform('android'), 'Android 手机')
  assert.equal(deviceNameFromPlatform('windows'), undefined)
  assert.equal(fallbackDeviceName({ clientType: 'wechat', userAgent: 'Mozilla/5.0 (iPhone)' }), '微信小程序')
  assert.equal(fallbackDeviceName({ userAgent: 'Mozilla/5.0 (iPhone)' }), 'iPhone')
  assert.equal(fallbackDeviceName({ platform: 'harmonyos' }), '鸿蒙设备')
  assert.equal(fallbackDeviceName({}), undefined)
})

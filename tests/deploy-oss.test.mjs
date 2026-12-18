import assert from 'node:assert/strict';
import {join} from 'node:path';
import {test} from 'node:test';
import {readOssDeployment, uploadStaticSite} from '../scripts/deploy-oss.mjs';

test('解析 OSS 目录和可选 CLI 配置，拒绝空目标和非法路径', () => {
  assert.deepEqual(readOssDeployment({OSS_DEPLOY_URL: 'oss://fixture-bucket/'}), {
    url: 'oss://fixture-bucket', options: [],
  });
  assert.deepEqual(readOssDeployment({
    OSS_DEPLOY_URL: 'oss://fixture-bucket/site/ipod/', OSS_DEPLOY_PROFILE: 'fixture', OSS_DEPLOY_ENDPOINT: 'oss-cn-test.aliyuncs.com',
  }), {url: 'oss://fixture-bucket/site/ipod', options: ['--profile=fixture', '--endpoint=oss-cn-test.aliyuncs.com']});
  for (const url of ['', 'https://example.test/dir', 'oss://fixture-bucket/site/../root', 'oss://fixture-bucket/site?query']) {
    assert.throws(() => readOssDeployment({OSS_DEPLOY_URL: url}), /OSS_DEPLOY_URL/);
  }
});

test('先上传资源，最后替换入口，资源失败不上传入口', () => {
  const config = readOssDeployment({OSS_DEPLOY_URL: 'oss://fixture-bucket/site'});
  const calls = [];
  uploadStaticSite('fixture-dist', config, args => calls.push(args));
  assert.deepEqual(calls, [
    ['oss', 'cp', 'fixture-dist/', 'oss://fixture-bucket/site/', '--recursive', '--force', '--exclude', 'index.html',
      '--disable-ignore-error', '--disable-all-symlink', '--disable-dir-object'],
    ['oss', 'cp', join('fixture-dist', 'index.html'), 'oss://fixture-bucket/site/index.html', '--force', '--meta', 'Cache-Control:no-cache'],
  ]);
  let starts = 0;
  assert.throws(() => uploadStaticSite('fixture-dist', config, () => {
    starts++;
    throw new Error('测试上传失败');
  }), /测试上传失败/);
  assert.equal(starts, 1);
});

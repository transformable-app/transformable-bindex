const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const projectRoot = __dirname
const monorepoRoot = path.resolve(projectRoot, '../..')

const config = getDefaultConfig(projectRoot)

config.watchFolders = [
  path.resolve(monorepoRoot, 'src/lib/bindex'),
  path.resolve(monorepoRoot, 'packages'),
]

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
]

const queryStringBase = path.resolve(projectRoot, 'node_modules/query-string/base.js')
const defaultResolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Shared label hooks must use the same React instance as the native renderer.
  if (moduleName === 'react') return { type: 'sourceFile', filePath: require.resolve('react') }
  if (moduleName === 'query-string') {
    return { type: 'sourceFile', filePath: queryStringBase }
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform)
  }
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = config

const { withPodfile } = require('expo/config-plugins')

module.exports = (config) => withPodfile(config, (mod) => {
  const marker = '  post_install do |installer|'
  const patch = `    # Xcode 27 rejects fmt 11's consteval format strings under C++20.
    header = installer.sandbox.root + 'fmt/include/fmt/base.h'
    if header.exist? && header.read.include?('#if !defined(__cpp_lib_is_constant_evaluated)')
      header.chmod(0644)
      header.write(header.read.sub('#if !defined(__cpp_lib_is_constant_evaluated)', '#if 1 // Disable fmt consteval for Xcode 27'))
    end`
  const { contents } = mod.modResults
  if (!contents.includes('Disable fmt consteval for Xcode 27')) {
    if (!contents.includes(marker)) throw new Error('Missing iOS Podfile post_install hook')
    mod.modResults.contents = contents.replace(marker, marker + '\n' + patch)
  }
  return mod
})

require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name             = 'CactusNative'
  s.version          = package['version']
  s.summary          = package['description']
  s.homepage         = 'https://cactuscompute.com'
  s.license          = 'Apache-2.0'
  s.author           = 'Pocket AI'
  s.platforms        = { :ios => '16.4' }
  s.source           = { :path => '.' }
  s.swift_version    = '5.9'

  s.source_files     = '*.{h,m,swift}'
  s.public_header_files = 'cactus_engine.h', 'cactus_graph.h'
  s.preserve_paths   = 'module.modulemap', 'cactus-ios.xcframework'

  if File.exist?(File.join(__dir__, 'cactus-ios.xcframework'))
    s.vendored_frameworks = 'cactus-ios.xcframework'
  end

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_INCLUDE_PATHS' => '$(PODS_TARGET_SRCROOT)',
    'HEADER_SEARCH_PATHS' => '"$(PODS_TARGET_SRCROOT)"',
  }

  s.dependency 'React-Core'
end

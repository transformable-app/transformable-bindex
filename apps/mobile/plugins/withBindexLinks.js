const { withAppDelegate } = require('expo/config-plugins')

// Default Expo AppDelegate forwards links already. Preserve forwarding for the
// custom scene lifecycle used by the existing Bindex native project as well.
module.exports = (config) =>
  withAppDelegate(config, (mod) => {
    let source = mod.modResults.contents
    if (!source.includes('class BindexSceneDelegate')) return mod
    const startup =
      'app.reactNativeFactory?.startReactNative(withModuleName: "main", in: window, launchOptions: app.initialOptions)'
    if (source.includes(startup)) {
      source = source.replace(
        startup,
        `var launchOptions = app.initialOptions ?? [:]
    if let activity = connectionOptions.userActivities.first {
      launchOptions[.userActivityDictionary] = ["UIApplicationLaunchOptionsUserActivityKey": activity, "UIApplicationLaunchOptionsUserActivityTypeKey": activity.activityType]
    }
    if let context = connectionOptions.urlContexts.first {
      launchOptions[.url] = context.url
      launchOptions[.sourceApplication] = context.options.sourceApplication
    }
    app.reactNativeFactory?.startReactNative(withModuleName: "main", in: window, launchOptions: launchOptions)`,
      )
    }
    const marker = '    window.makeKeyAndVisible()\n  }\n}'
    if (!source.includes('func scene(_ scene: UIScene, continue userActivity:')) {
      if (!source.includes(marker))
        throw new Error('Bindex scene lifecycle changed; review link forwarding')
      source = source.replace(
        marker,
        `    window.makeKeyAndVisible()
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = RCTLinkingManager.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    for context in URLContexts {
      _ = RCTLinkingManager.application(UIApplication.shared, open: context.url, options: [:])
    }
  }
}`,
      )
    }
    mod.modResults.contents = source
    return mod
  })

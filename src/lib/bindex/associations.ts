/** Public signing identifiers only; never load signing keys here. */
export function appleAssociation(appID: string | undefined) {
  if (!appID || !/^[A-Z0-9]{10}\.app\.transformable\.bindex$/.test(appID)) return null
  return { applinks: { apps: [], details: [{ appID, paths: ['/bin/*'] }] } }
}

export function androidAssociation(fingerprints: string | undefined) {
  const values =
    fingerprints
      ?.split(',')
      .map((value) => value.trim())
      .filter(Boolean) ?? []
  if (!values.length || values.some((value) => !/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/i.test(value)))
    return null
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'app.transformable.bindex',
        sha256_cert_fingerprints: values,
      },
    },
  ]
}

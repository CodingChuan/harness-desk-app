/**
 * The host half is intentionally inert. The desktop shell owns all update
 * networking and installation; this package only contributes its browser
 * settings section through the DSH client loader.
 */
export const name = '@harnessdesk/desktop-updater';
export const inject = [];

export function apply() {
  // The patch entry is enough to make the client half part of the web bundle.
}

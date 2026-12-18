/**
 * Render infra/gcp/terraform/startup.sh.tftpl outside Terraform (for provision.sh and the tests).
 * Supports exactly the templatefile subset the template uses: ${name}, $${ / %%{ escapes and
 * `%{ if name ~}` ... `%{ endif ~}` blocks. A missing name is an error, as in templatefile.
 * Substituted values are inserted verbatim (never re-interpolated), as in templatefile.
 *
 *   bun infra/gcp/render-startup.ts KEY=VALUE ... [compose_yml=@path ...] > startup.sh
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const GCP_DIR = dirname(import.meta.path);
export const TEMPLATE = join(GCP_DIR, 'terraform', 'startup.sh.tftpl');

const truthy = (v: unknown) => v === true || v === 'true' || v === '1';

export function renderStartup(vars: Record<string, string | boolean | number>, template = readFileSync(TEMPLATE, 'utf8')): string {
  const need = (name: string) => {
    if (!(name in vars)) throw new Error(`template needs ${name}`);
    return vars[name];
  };
  const blocks = template.replace(/%\{ if (\w+) ~\}\n([\s\S]*?)%\{ endif ~\}\n/g, (_, name: string, body: string) => (truthy(need(name)) ? body : ''));
  if (/(^|[^%])%\{/.test(blocks)) throw new Error('unsupported template directive');
  // One pass, so values containing `${` or `$${` stay exactly as given.
  return blocks.replace(/\$\$\{|%%\{|\$\{(\w+)\}/g, (m, name?: string) => (m === '$${' ? '${' : m === '%%{' ? '%{' : String(need(name!))));
}

/** The file-content variables, read from this directory as Terraform's main.tf does. */
export function bundledFiles(): Record<string, string> {
  return {
    compose_yml: readFileSync(join(GCP_DIR, 'docker-compose.yml'), 'utf8'),
    caddyfile: readFileSync(join(GCP_DIR, 'Caddyfile'), 'utf8'),
    backup_sh: readFileSync(join(GCP_DIR, 'gcs-backup.sh'), 'utf8'),
  };
}

if (import.meta.main) {
  const vars: Record<string, string> = { ...bundledFiles() };
  for (const a of process.argv.slice(2)) {
    const i = a.indexOf('=');
    if (i < 1) throw new Error(`expected KEY=VALUE: ${a}`);
    const v = a.slice(i + 1);
    vars[a.slice(0, i)] = v.startsWith('@') ? readFileSync(v.slice(1), 'utf8') : v;
  }
  process.stdout.write(renderStartup(vars));
}

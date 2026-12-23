export async function copyText(text: string, label: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    prompt(label, text);
    return false;
  }
}

export async function copyInvite(link: string, toast: (message: string) => void) {
  if (await copyText(link, "Copy this invite link:")) toast("invite link copied");
}

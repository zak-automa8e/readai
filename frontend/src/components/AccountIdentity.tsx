/** The name over the full email, at the top of an account menu. */
export const AccountIdentity = ({ name, email }: { name: string; email: string }) => (
  <>
    <span className="block truncate" title={name}>{name}</span>
    <span dir="ltr" className="block truncate text-left text-xs font-normal text-muted-foreground rtl:text-right">{email}</span>
  </>
);

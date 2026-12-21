// A recipe's license, linked to the license text when it is a Creative Commons one ("CC BY 4.0", "CC BY-SA 4.0"),
// because those licenses ask for the link next to the credit.
export default function LicenseLink({ license }: { license: string }) {
  const cc = /^CC (BY(?:-SA)?) (\d\.\d)$/.exec(license);
  if (!cc) return <>{license}</>;
  return (
    <a href={`https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2]}/`} target="_blank" rel="noreferrer license">{license}</a>
  );
}

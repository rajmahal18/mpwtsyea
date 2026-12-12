export function ParticipantAccountQR({eventId,membershipId,name,role="Participant"}:{eventId:string;membershipId:string;name:string;role?:"Participant"|"Facilitator"}){
 const base=`/api/events/${encodeURIComponent(eventId)}/members/${encodeURIComponent(membershipId)}/account-qr`;
 return <section className="panel participant-account-qr">
  <div className="eyebrow">IDENTITY ACCESS / ACCOUNT QR</div>
  <h2>{role} sign-in QR</h2>
  <p>This QR opens {name}'s personalized account sign-in page. It is an account locator, not a password or automatic login credential.</p>
  <details>
   <summary>View QR code</summary>
   <div className="participant-account-qr-preview"><img src={base} width="280" height="280" alt={`Account sign-in QR for ${name}`}/></div>
   <div className="overall-actions"><a className="button" href={`${base}?download=1`}>Download PNG</a><a className="secondary button" href={`${base}?format=svg&download=1`}>Download SVG</a></div>
  </details>
 </section>;
}

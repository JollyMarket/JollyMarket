D='/Users/mu/Repos/JollyMarket-wt/brand-auth/supabase/templates/'
SANS="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
T={
'magic_link':('Your sign-in link','Your sign-in link','Tap the button below to sign in. This link works once and expires shortly.','Sign in','You received this email because someone requested a sign-in link for this address on JollyMarket. If that wasn’t you, you can safely ignore it.'),
'confirmation':('Confirm your email','Confirm your email','Welcome to JollyMarket. Confirm your email address to finish setting up your account.','Confirm email','You received this email because this address was used to sign up for JollyMarket. If that wasn’t you, you can safely ignore it.'),
'recovery':('Reset your password','Reset your password','We received a request to reset your JollyMarket password. Choose a new one using the button below.','Reset password','You received this email because a password reset was requested for this address. If you didn’t ask for it, your password stays unchanged.'),
'email_change':('Confirm your new email','Confirm your new email','Confirm that you want to change your JollyMarket email address from {{ .Email }} to <strong>{{ .NewEmail }}</strong>.','Confirm change','You received this email because an email change was requested for your JollyMarket account. If that wasn’t you, ignore this email and your address stays the same.'),
'invite':('You’ve been invited to JollyMarket','You’ve been invited to JollyMarket','A friend invited you to JollyMarket — private prediction markets for your group. Accept the invite to create your account.','Accept invite','You received this email because someone invited this address to JollyMarket. If you weren’t expecting it, you can ignore it.'),
}
for k,(title,h,body,btn,why) in T.items():
    open(D+k+'.html','w').write(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>{title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F3EA;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F7F3EA;">
  <tr>
    <td align="center" style="padding:40px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
        <tr>
          <td style="padding:0 4px 20px 4px;">
            <img src="https://jollymarket.fyi/brand/email-logo.png" height="32" alt="JollyMarket" style="display:block;height:32px;width:auto;border:0;outline:none;text-decoration:none;">
          </td>
        </tr>
        <tr>
          <td style="background-color:#FFFDF8;border:1px solid #E6DED1;border-radius:16px;padding:36px 32px;">
            <h1 style="margin:0 0 16px 0;font-family:'Fraunces',Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;font-weight:600;color:#1C1715;">{h}</h1>
            <p style="margin:0 0 28px 0;font-family:{SANS};font-size:16px;line-height:1.6;color:#1C1715;">{body}</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td align="center" bgcolor="#2E5E3E" style="border-radius:10px;background-color:#2E5E3E;">
                  <a href="{{{{ .ConfirmationURL }}}}" style="display:inline-block;padding:13px 26px;font-family:{SANS};font-size:16px;font-weight:600;line-height:1;color:#F7F3EA;text-decoration:none;border-radius:10px;">{btn}</a>
                </td>
              </tr>
            </table>
            <p style="margin:28px 0 6px 0;font-family:{SANS};font-size:13px;line-height:1.5;color:#6F6862;">Button not working? Copy and paste this link into your browser:</p>
            <p style="margin:0 0 24px 0;font-family:{SANS};font-size:13px;line-height:1.5;word-break:break-all;"><a href="{{{{ .ConfirmationURL }}}}" style="color:#2E5E3E;text-decoration:underline;">{{{{ .ConfirmationURL }}}}</a></p>
            <p style="margin:0;padding-top:20px;border-top:1px solid #E6DED1;font-family:{SANS};font-size:13px;line-height:1.5;color:#6F6862;">{why}</p>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:24px 4px 0 4px;font-family:{SANS};font-size:12px;line-height:1.5;color:#6F6862;">
            <span style="color:#D4A02A;">&#10022;</span><br>
            JollyMarket &middot; Questions? <a href="mailto:hello@jollymarket.fyi" style="color:#6F6862;text-decoration:underline;">hello@jollymarket.fyi</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>
''')

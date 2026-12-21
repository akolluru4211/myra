update public.edthon_events
set price_paise=0, poster='/edthon-poster.png',
description='Choose a challenge, pitch your idea in slides and build a working prototype. After slide approval, submit a GitHub repository or Vercel demo. Entry is free for teams of one to four.'
where id='2e42bff1-4563-44de-859b-5ab001232027' and price_paise in (0,4900);

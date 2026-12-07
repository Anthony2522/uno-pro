import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const profile=readFileSync(new URL("../src/components/uno/ProfileDialog.tsx",import.meta.url),"utf8");
test("profile opens in read-only mode, then allows explicit editing without automatic text focus",()=>{
  assert.match(profile,/\[editing, setEditing\] = useState\(false\)/);
  assert.match(profile,/onOpenAutoFocus=\{event => \{ event\.preventDefault\(\); titleRef\.current\?\.focus/);
  assert.match(profile,/\{editing && <form id="profile-edit-fields"/);
  const avatar=profile.indexOf('portrait={currentPortrait} />');
  const rows=profile.indexOf('<GameStatsRows stats={stats}/>');
  const edit=profile.indexOf('Fazer alterações');
  const signout=profile.indexOf('onClick={() => void action(signOut)}');
  assert.ok(avatar>=0 && avatar<rows && rows<edit && edit<signout);
});

test("wallet balances and help appear before online statistics in own and other profiles",()=>{
  const others=readFileSync(new URL("../src/components/uno/PlayerStats.tsx",import.meta.url),"utf8");
  assert.ok(profile.indexOf("<RewardBalances wallet={wallet}/>")<profile.indexOf("<GameStatsRows stats={stats}/>"));
  assert.match(profile,/<RewardBalances wallet=\{wallet\}\/>/);
  assert.ok(others.indexOf("<RewardBalances wallet={wallet}/>")<others.indexOf("<GameStatsRows stats={stats}/>"));
  assert.match(others,/Como funcionam as recompensas/);
});

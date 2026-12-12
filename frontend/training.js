const $ = id => document.getElementById(id);
const chapters = [
  ['舰桥入门', [21,22,23,24,25,26]],
  ['主动技能', [1,2,3,4,7,8,9,11,12,13,14,18]],
  ['采集与强化', [5,6,10,15,16,17,19,20]],
  ['结业演习', [27]]
];
const order = chapters.flatMap(([,ids]) => ids);
const lessons = {
  21:['驾驶旗舰','正式对局有六支舰队，最后幸存的一方获胜。这里的靶舰不会追击。用 W、A、S、D 或方向键前后左右移动，可同时按两个键斜飞。','从起点向任意方向飞行 60 单位。'],
  22:['观察星图','右上角星图标示本舰、星系和已发现的接触。拉近观察交战，拉远规划航线。阵亡后将自动获得全图视野，按住左键可拖动画面。','将光标移到太空中，滚动鼠标滚轮缩放。'],
  23:['穿越迷雾','敌舰离开探测范围就会隐去。右方有一艘靶舰藏在迷雾中。先侦察再接战，别把星图上的空白当成安全区。','按住 D 向右接近，直到发现靶舰。'],
  24:['主激光','鼠标控制瞄准方向，飞行方向独立。炮口转向需要时间，保持光束照在敌舰上才能持续造成伤害。','指向右侧靶舰，按住鼠标左键直至命中。'],
  25:['能量管理','持续开火会耗尽下方能量条，过热期间无法发射。实战中可分段射击，给电容留出恢复时间。','按住左键连续开火，直到能量耗尽。'],
  26:['临时结盟','按 G 向最近的可见敌舰请求结盟。盟友共享视野和技能，队伍最多三舰。观察下方技能栏，靶舰带有舰体护盾。','按 G 与靶舰结盟，查看共享技能。'],
  27:['最后的幸存者','你和左下方的预备舰暂时结盟。消灭右侧靶舰后将继承技能。一旦场上只剩一个同盟，零号协议会解除同盟，只有一艘舰能获胜。','对准右侧靶舰，按住左键将其击毁。']
};
const hints = {
  1:'近身时反击。主动技能按 1–8 对应槽位施放，冷却结束后可再用。',
  2:'接战前开启，把减伤时间留给敌方火力最密集的几秒。',
  3:'把光标放在想去的方向，脱离近战。留一次充能应对追击。',
  4:'先靠近靶舰，再观察护卫舰追击。可借它们牵制敌人。',
  7:'等敌人靠近后发动，趁它减速时追击或撤离。',
  8:'停留在护盾覆盖区内，与盟友一起防守资源点。',
  9:'把光标放在右侧航线，提前探查视野边缘的埋伏。',
  11:'把光标放在靶舰附近，用诱饵探路，避免旗舰先暴露。',
  12:'留意星图回波。扫描能预警，仍需靠近确认目标身份。',
  13:'靠近行星后施放，封锁对手采集资源的路线。',
  14:'试着把鼠标指向空处，观察光束自动转向右侧靶舰。',
  18:'靠近目标，保持距离直到引导结束。护盾能阻挡这项技能。',
  5:'飞过资源点即可拾取。被动强化在本局持续生效，不占主动槽位。',
  6:'适合配合连续命中，在对方撤出射程前打出更多伤害。',
  10:'更早发现接触，为转向和选择交战距离留出时间。',
  15:'搭配远距观测，尽量在敌人够不到的位置开火。',
  16:'持续交火时能减少损耗，仍需注意剩余耐久。',
  17:'观察下方耐久上限的变化。开战前收集能提高生存能力。',
  19:'观察下方能量条。更大容量能延长连续开火时间。',
  20:'这是一次性补给。当前舰体已受损，拾取后对比耐久条。'
};
export class Training {
  constructor(load, exit) {
    this.load = load;
    this.exit = exit;
    this.meta = new Map();
    for (const [chapter, ids] of chapters) {
      const group = document.createElement('optgroup');
      group.label = chapter;
      for (const id of ids) group.append(new Option(lessons[id]?.[0] || '技能 '+id, id));
      $('lessonPicker').add(group);
    }
    $('lessonPicker').onchange = e => { this.go(Number(e.target.value)); e.target.blur(); };
    $('previousLesson').onclick = () => this.go(order[this.index-1]);
    $('retryLesson').onclick = () => this.go(this.id);
    $('nextLesson').onclick = () => this.id === 27 ? this.exit() : this.go(order[this.index+1]);
    $('leaveTraining').onclick = exit;
  }
  catalog(skills) {
    for (const skill of skills) {
      if (this.meta.has(skill.id)) continue;
      this.meta.set(skill.id,skill);
      $('lessonPicker').options[order.indexOf(skill.id)].text = skill.name;
    }
  }
  open() {
    document.body.classList.add('training');
    this.active = true;
    $('training').hidden = false;
    this.go(21);
  }
  close() {
    document.body.classList.remove('training');
    this.active = false;
    $('training').hidden = true;
  }
  go(id) {
    this.id = id;
    this.index = order.indexOf(id);
    this.duel = this.done = this.hot = false;
    const [chapter] = chapters.find(([,ids]) => ids.includes(id));
    const active = chapter === '主动技能';
    $('stage').textContent = '训练场 / '+chapter;
    $('stepCount').textContent = String(this.index+1).padStart(2,'0')+' / '+order.length;
    $('trainProgress').value = this.index;
    $('lessonPicker').value = id;
    $('trainExplain').textContent = lessons[id]?.[1] || (this.meta.get(id)?.desc || '')+'。'+hints[id];
    $('trainTask').textContent = lessons[id]?.[2] || (id===18 ? '指向右侧靶舰，按 1 后等待 1.5 秒。'
      : active ? '按数字 1 或点击下方第一个技能槽施放。' : '按 D 飞向右侧资源，拾取后松开。');
    $('previousLesson').disabled = !this.index;
    $('nextLesson').textContent = id===27 ? '结束' : '跳过';
    $('training').classList.remove('passed');
    this.load(id);
  }
  update(st,p,zoom) {
    if (!p || this.done || st.lesson !== this.id || !st.frame) return;
    const target = st.fleets.find(f => f.id===1);
    let success;
    switch(this.id) {
      case 21: success = Math.hypot(p.x-2400,p.y-1800)>=60; break;
      case 22: success = zoom!==1; break;
      case 23: success = !!target; break;
      case 24: success = target?.hp < target?.maxHp || p.kills>0; break;
      case 25:
        if (!this.hot && p.overheated) {
          this.hot = true;
          $('trainTask').textContent = '现在松开左键，等待能量恢复至一半。';
        }
        success = this.hot && !p.firing && p.energy>=p.maxEnergy*.5; break;
      case 26: success = p.ally>=0; break;
      case 27:
        if (st.phase===1 && !this.duel) {
          this.duel = true;
          $('trainTask').textContent = '同盟已解除。按 1 施放继承的脉冲震荡，或用主激光消灭左下方的预备舰。';
        }
        success = st.phase===2 && st.winner===0; break;
      case 18: success = target?.invaded>0 || st.events.some(e=>e.type===8 && e.actor===0); break;
      default:
        success = chapters[1][1].includes(this.id)
          ? p.slots.some(s=>s.type===this.id && s.cd>0) || st.events.some(e=>e.type===3 && e.actor===0 && e.skill===this.id)
          : st.skills.some(s=>s.id===this.id && s.count>0);
    }
    if (!success) return;
    this.done = true;
    $('training').classList.add('passed');
    $('trainProgress').value = this.index+1;
    $('trainTask').textContent = this.id===27 ? '演习胜利。返回主界面，选择「开始游戏」进入正式战局。' : '✓  练习完成。可继续试飞，或进入下一课。';
    $('nextLesson').textContent = this.id===27 ? '返回主页' : '下一课';
  }
}

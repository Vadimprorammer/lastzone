/* LAST ZONE - items, recipes, pixel icons, inventory container */
'use strict';
(function(){
  // categories: res, food, tool, med, build
  LZ.CATS = { all: 'Всё', res: 'Ресурсы', food: 'Еда', tool: 'Инструменты', med: 'Медицина', build: 'Строительство' };
  var I = LZ.ITEMS = {
    wood:      { n: 'Древесина', cat: 'res', st: 40, d: 'Брёвна с поваленного дерева. Основной строительный материал.', ic: [['r',2,6,12,5,'#7a4a24'],['r',2,6,12,1,'#9a6a3a'],['c',13,8,2.5,'#c8a070'],['c',13,8,1,'#7a4a24']] },
    stick:     { n: 'Ветки', cat: 'res', st: 40, d: 'Сухие ветки. Топливо и основа для инструментов.', ic: [['l',2,13,13,3,'#8a5a30',2],['l',4,14,12,6,'#6a4220',2],['l',9,6,11,2,'#8a5a30',1]] },
    stone:     { n: 'Камень', cat: 'res', st: 40, d: 'Твёрдый камень для инструментов и строительства.', ic: [['p',[3,12,5,6,10,4,14,8,13,13],'#8a8a84'],['p',[5,7,9,5,11,8],'#aaa9a2']] },
    leaves:    { n: 'Листья', cat: 'res', st: 40, d: 'Кровля для укрытий и растопка.', ic: [['p',[3,13,6,4,13,2,11,10],'#4e8a30'],['l',3,13,12,3,'#2e5a1a',1]] },
    fiber:     { n: 'Волокно', cat: 'res', st: 40, d: 'Растительное волокно. Верёвки, бинты, крепления.', ic: [['l',4,14,6,2,'#a8b860',1],['l',7,14,8,2,'#98a850',1],['l',10,14,11,3,'#b8c870',1],['l',3,9,13,8,'#c8b880',1]] },
    scrap:     { n: 'Металлолом', cat: 'res', st: 30, d: 'Ржавый металл. Нужен для лучших инструментов.', ic: [['r',2,8,9,5,'#7a6a5a'],['r',7,4,6,6,'#9a5a30'],['r',8,5,2,2,'#c07040']] },
    berries:   { n: 'Ягоды', cat: 'food', st: 20, d: 'Лесные ягоды. Немного еды и влаги.', use: { hunger: 8, thirst: 4 }, ic: [['c',6,9,2.5,'#b0182a'],['c',10,10,2.5,'#c02030'],['c',8,6,2.5,'#901020'],['l',8,3,9,1,'#3a6a20',1]] },
    mushroom:  { n: 'Гриб', cat: 'food', st: 20, d: 'Сырой гриб. Рискованно есть сырым — лучше пожарить.', use: { hunger: 6, risk: [0.25, -8, 'Гриб оказался ядовитым!'] }, ic: [['r',7,8,3,6,'#e8dcc0'],['p',[2,9,8,3,14,9],'#9a5a30']] },
    mushroom_c:{ n: 'Жареный гриб', cat: 'food', st: 20, d: 'Безопасный и сытный.', use: { hunger: 15 }, ic: [['r',7,8,3,6,'#c8a070'],['p',[2,9,8,3,14,9],'#6a3a18']] },
    meat_raw:  { n: 'Сырое мясо', cat: 'food', st: 10, d: 'Сырое мясо. Пожарьте на костре.', use: { hunger: 10, risk: [0.45, -10, 'Вам плохо от сырого мяса'] }, ic: [['p',[2,8,6,3,13,5,14,11,8,14],'#b83a3a'],['c',11,6,1.5,'#f0e0d0']] },
    meat_c:    { n: 'Жареное мясо', cat: 'food', st: 10, d: 'Сытная горячая еда.', use: { hunger: 38, hp: 6 }, ic: [['p',[2,8,6,3,13,5,14,11,8,14],'#7a4020'],['c',11,6,1.5,'#f0e0d0']] },
    water_raw: { n: 'Сырая вода', cat: 'food', st: 10, d: 'Вода из озера или реки. Лучше вскипятить.', use: { thirst: 22, risk: [0.3, -6, 'Сырая вода викликала нудоту'] }, ic: [['r',5,4,6,10,'#5a7a6a'],['r',6,7,4,6,'#6a9a9a'],['r',6,2,4,2,'#3a3a2a']] },
    water_c:   { n: 'Чиста вода', cat: 'food', st: 10, d: 'Кипʼячена питна вода.', use: { thirst: 40 }, ic: [['r',5,4,6,10,'#5a7a8a'],['r',6,7,4,6,'#7ac0e0'],['r',6,2,4,2,'#3a3a2a']] },
    canned:    { n: 'Консервы', cat: 'food', st: 10, d: 'Армейские консервы. Находка!', use: { hunger: 40, thirst: 6 }, ic: [['r',3,5,10,8,'#8a8a80'],['r',3,7,10,4,'#a03a2a'],['r',3,5,10,1,'#c0c0b8']] },
    bandage:   { n: 'Бинт', cat: 'med', st: 10, d: 'Перевязка: восстанавливает 25 здоровья.', use: { hp: 25 }, ic: [['r',3,6,10,5,'#e8e4d8'],['r',7,6,2,5,'#c03030'],['r',6,7,4,3,'#c03030']] },
    medkit:    { n: 'Аптечка', cat: 'med', st: 5, d: 'Значительно восстанавливает здоровье.', use: { hp: 60 }, ic: [['r',2,4,12,9,'#d8d8d0'],['r',7,5,2,7,'#c02020'],['r',4,7,8,3,'#c02020']] },
    axe_stone: { n: 'Каменный топор', cat: 'tool', st: 1, d: 'Рубит деревья и откалывает камень. ЛКМ — удар.', tool: { kind: 'axe', dmg: 12, chop: 1, dur: 90 }, ic: [['l',3,14,10,4,'#8a5a30',2],['p',[8,2,13,3,14,8,10,7],'#8a8a84']] },
    axe_metal: { n: 'Металлический топор', cat: 'tool', st: 1, d: 'Крепкий топор из металлолома. Рубит вдвое быстрее.', tool: { kind: 'axe', dmg: 18, chop: 2, dur: 220 }, ic: [['l',3,14,10,4,'#6a4220',2],['p',[8,2,14,2,14,9,10,7],'#b8c0c8']] },
    spear:     { n: 'Деревянное копьё', cat: 'tool', st: 1, d: 'Оружие для охоты. Большая дальность удара.', tool: { kind: 'spear', dmg: 34, dur: 60 }, ic: [['l',2,14,12,4,'#8a5a30',1.5],['p',[11,5,14,2,13,6],'#8a8a84']] },
    spear_metal:{ n: 'Металлическое копьё', cat: 'tool', st: 1, d: 'Смертоносное копьё с металлическим наконечником.', tool: { kind: 'spear', dmg: 52, dur: 140 }, ic: [['l',2,14,12,4,'#6a4220',1.5],['p',[10,6,15,1,13,7],'#c8d0d8']] },
    torch:     { n: 'Факел', cat: 'tool', st: 5, d: 'Свет и тепло ночью. Горит ограниченное время.', tool: { kind: 'torch', dmg: 6, dur: 300 }, ic: [['l',5,14,9,6,'#7a4a24',2],['c',10,4,2.5,'#f0a020'],['c',10,4,1.2,'#fff0a0']] },
    flask:     { n: 'Фляга', cat: 'tool', st: 1, d: 'Позволяет набирать воду (E у водоёма).', tool: { kind: 'flask' }, ic: [['r',4,5,8,9,'#7a5a3a'],['r',6,2,4,3,'#5a3a2a'],['r',5,8,6,1,'#5a3a2a']] },
    kit_campfire:  { n: 'Костёр', cat: 'build', st: 5, build: 'campfire', d: 'Тепло, свет и приготовление пищи. Разместите в мире.', ic: [['l',3,13,13,10,'#7a4a24',2],['l',3,10,13,13,'#6a4220',2],['p',[5,10,8,2,11,10],'#f08020'],['p',[7,10,8,5,9,10],'#ffe060']] },
    kit_shelter:   { n: 'Укрытие', cat: 'build', st: 5, build: 'shelter', d: 'Простой навес из веток. Можно спать.', ic: [['p',[2,13,8,4,14,13],'#4e7a30'],['l',2,13,8,4,'#6a4220',1]] },
    kit_tent:      { n: 'Палатка', cat: 'build', st: 5, build: 'tent', d: 'Тёплая палатка. Сон и точка возрождения.', ic: [['p',[2,13,8,3,14,13],'#8a7a50'],['p',[6,13,8,7,10,13],'#3a3020']] },
    kit_wall:      { n: 'Деревянная стена', cat: 'build', st: 10, build: 'wall', d: 'Секция частокола 3 м. Защита базы.', ic: [['r',2,3,3,11,'#8a6a40'],['r',6,3,3,11,'#7a5a34'],['r',10,3,3,11,'#8a6a40'],['r',1,6,14,1,'#5a4020']] },
    kit_storage:   { n: 'Сундук', cat: 'build', st: 5, build: 'storage', d: 'Хранилище на 20 ячеек.', ic: [['r',2,5,12,8,'#7a5a34'],['r',2,5,12,2,'#5a3a20'],['r',7,7,2,2,'#c0a040']] },
    kit_workbench: { n: 'Верстак', cat: 'build', st: 5, build: 'workbench', d: 'Открывает сложные рецепты рядом с ним.', ic: [['r',1,5,14,3,'#8a6a40'],['r',2,8,2,6,'#6a4a28'],['r',12,8,2,6,'#6a4a28'],['r',5,2,5,3,'#8a8a84']] },
    kit_bed:       { n: 'Кровать', cat: 'build', st: 5, build: 'bed', d: 'Мягкая кровать. Полноценный сон, быстрое восстановление и точка возрождения.', ic: [['r',2,5,12,7,'#6a4a28'],['r',2,5,12,2,'#4a3020'],['r',3,6,10,4,'#c8b890'],['r',3,7,10,2,'#a08060']] },
    kit_floor:     { n: 'Деревянный пол', cat: 'build', st: 10, build: 'floor', d: 'Секция пола 3×3 м. Основание для базы.', ic: [['r',1,3,14,10,'#8a6a40'],['r',1,3,14,2,'#6a4a28'],['r',3,5,3,6,'#7a5a34']] },
    kit_ceiling:   { n: 'Деревянный потолок', cat: 'build', st: 10, build: 'ceiling', d: 'Крыша 3×3 м. Защита от дождя.', ic: [['r',1,2,14,8,'#7a5a34'],['r',1,8,14,2,'#5a3a20']] },
    kit_door:      { n: 'Деревянная дверь', cat: 'build', st: 5, build: 'door', d: 'Дверь для проёма. Можно закрыть засовом из палки.', ic: [['r',4,1,8,14,'#8a6a40'],['r',5,2,6,12,'#6a4a28'],['c',10,8,1.2,'#c0a040']] },
    kit_doorframe: { n: 'Дверной проём', cat: 'build', st: 5, build: 'doorframe', d: 'Стена с проёмом под дверь.', ic: [['r',1,1,3,14,'#7a5a34'],['r',12,1,3,14,'#7a5a34'],['r',1,1,14,2,'#6a4a28'],['r',1,13,14,2,'#6a4a28']] },
    kit_window:    { n: 'Оконный проём', cat: 'build', st: 5, build: 'window', d: 'Стена с окном. Смотреть можно, пройти — нет.', ic: [['r',1,1,14,14,'#7a5a34'],['r',4,4,8,7,'#4a80a0']] },
    kit_torch_wall:{ n: 'Настенный факел', cat: 'build', st: 5, build: 'torch_wall', d: 'Крепится на стену. Освещает помещение.', ic: [['l',7,14,9,6,'#7a4a24',2],['c',10,4,2.5,'#f0a020'],['r',4,10,4,2,'#5a3a20']] },
    kit_torch_ground:{ n: 'Напольный факел', cat: 'build', st: 5, build: 'torch_ground', d: 'Факел на стойке. Можно поставить на землю.', ic: [['l',7,14,9,6,'#7a4a24',2],['c',10,4,2.5,'#f0a020'],['r',7,12,2,4,'#5a3a20']] },
    kit_shelf:     { n: 'Полка', cat: 'build', st: 5, build: 'shelf', d: 'Деревянная полка для декора и порядка.', ic: [['r',1,6,14,2,'#8a6a40'],['r',2,8,2,4,'#6a4a28'],['r',12,8,2,4,'#6a4a28']] },
    kit_house:     { n: 'Каркас дома', cat: 'build', st: 1, build: 'house', d: 'Пустой деревянный дом. Обустройте внутри сами.', ic: [['r',2,4,12,10,'#8a6a40'],['r',2,2,12,2,'#5a3a20'],['r',6,8,4,6,'#3a3020']] }
  };
  LZ.RECIPES = [
    { out: 'axe_stone', req: { stick: 2, stone: 3, fiber: 2 } },
    { out: 'spear', req: { wood: 2, stone: 1, fiber: 1 } },
    { out: 'bandage', req: { fiber: 3 } },
    { out: 'torch', req: { stick: 1, leaves: 2, fiber: 1 } },
    { out: 'flask', req: { wood: 2, fiber: 2 } },
    { out: 'kit_campfire', req: { stick: 5, wood: 3 } },
    { out: 'kit_shelter', req: { stick: 8, leaves: 10, fiber: 4 } },
    { out: 'kit_workbench', req: { wood: 6, stone: 4, stick: 4 } },
    { out: 'kit_wall', req: { wood: 4, stick: 2, fiber: 2 }, st: 'workbench' },
    { out: 'kit_tent', req: { stick: 6, leaves: 8, fiber: 8, wood: 2 }, st: 'workbench' },
    { out: 'kit_storage', req: { wood: 8, scrap: 2 }, st: 'workbench' },
    { out: 'kit_bed', req: { wood: 6, leaves: 8, fiber: 6, stick: 4 }, st: 'workbench' },
    { out: 'kit_floor', req: { wood: 6, stick: 4 }, st: 'workbench' },
    { out: 'kit_ceiling', req: { wood: 5, stick: 3, leaves: 4 }, st: 'workbench' },
    { out: 'kit_doorframe', req: { wood: 5, stick: 3, fiber: 2 }, st: 'workbench' },
    { out: 'kit_door', req: { wood: 4, stick: 2, fiber: 2 }, st: 'workbench' },
    { out: 'kit_window', req: { wood: 4, stick: 2 }, st: 'workbench' },
    { out: 'kit_torch_wall', req: { stick: 1, leaves: 2, fiber: 1 }, st: 'workbench' },
    { out: 'kit_torch_ground', req: { stick: 2, leaves: 2, wood: 1 }, st: 'workbench' },
    { out: 'kit_shelf', req: { wood: 3, stick: 2 }, st: 'workbench' },
    { out: 'kit_house', req: { wood: 30, stick: 12, fiber: 8, leaves: 10 }, st: 'workbench' },
    { out: 'axe_metal', req: { scrap: 3, wood: 2, fiber: 2 }, st: 'workbench' },
    { out: 'spear_metal', req: { scrap: 2, wood: 2, fiber: 2 }, st: 'workbench' },
    { out: 'medkit', req: { bandage: 2, berries: 3, mushroom_c: 1 }, st: 'workbench' },
    { out: 'meat_c', req: { meat_raw: 1 }, st: 'fire' },
    { out: 'mushroom_c', req: { mushroom: 1 }, st: 'fire' },
    { out: 'water_c', req: { water_raw: 1 }, st: 'fire' }
  ];
  // where each material comes from (shown in crafting and item details)
  LZ.SOURCES = {
    wood: 'Рубайте дерева сокирою: сосна 3-4, дуб 5-6, сухе дерево 1-2',
    stick: 'Кучи веток на земле (2–4), кусты, обламывание нижних веток дерева (E, 2 раза), поваленные деревья',
    stone: 'Мелкие камни на земле (E, 2–3 шт.), валуны — топором (1 шт. за удар, до 5)',
    leaves: 'Кусты (E, 2–4), обламывание веток сосны/дуба, поваленные деревья',
    fiber: 'Высокая светлая трава (E, 2–3), туши оленя и волка',
    scrap: 'Кучи лома у дорог, разбитые автомобили (E), ящики',
    berries: 'Кусты с красными ягодами (E, 3–5)', mushroom: 'Грибы в лесу (E, 1–2)', meat_raw: 'Охота: убейте животное и освежуйте тушу (E)',
    water_raw: 'Набрать флягой у озера или реки (E)', bandage: 'Крафт: 3 волокна', mushroom_c: 'Пожарьте гриб на костре', canned: 'Ящики, автомобили', water_c: 'Вскипятите сырую воду на костре; ящики'
  };
  LZ.STATION_NAMES = { workbench: 'Нужен верстак рядом', fire: 'Нужен горящий костёр рядом' };

  // ---------- pixel icons ----------
  var cache = {};
  LZ.icon = function(id){
    if (cache[id]) return cache[id];
    var c = document.createElement('canvas'); c.width = c.height = 16; var x = c.getContext('2d');
    var it = I[id]; if (!it) return '';
    it.ic.forEach(function(o){
      x.fillStyle = x.strokeStyle = o[o[0] === 'l' ? 5 : (o[0] === 'p' ? 2 : (o[0] === 'c' ? 4 : 5))];
      if (o[0] === 'r') x.fillRect(o[1], o[2], o[3], o[4]);
      else if (o[0] === 'c'){ x.beginPath(); x.arc(o[1], o[2], o[3], 0, 6.29); x.fill(); }
      else if (o[0] === 'l'){ x.lineWidth = o[6]; x.beginPath(); x.moveTo(o[1], o[2]); x.lineTo(o[3], o[4]); x.stroke(); }
      else if (o[0] === 'p'){ var p = o[1]; x.beginPath(); x.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); x.fill(); }
    });
    // dark outline for readability
    var img = x.getImageData(0, 0, 16, 16), d = img.data, out = x.createImageData(16, 16), o2 = out.data;
    for (var j = 0; j < 16; j++) for (var i = 0; i < 16; i++){
      var k = (j * 16 + i) * 4;
      if (d[k + 3] > 100){ o2[k] = d[k]; o2[k + 1] = d[k + 1]; o2[k + 2] = d[k + 2]; o2[k + 3] = 255; continue; }
      var edge = false;
      [[1,0],[-1,0],[0,1],[0,-1]].forEach(function(v){ var a = i + v[0], b = j + v[1]; if (a >= 0 && a < 16 && b >= 0 && b < 16 && d[(b * 16 + a) * 4 + 3] > 100) edge = true; });
      if (edge){ o2[k] = 10; o2[k + 1] = 10; o2[k + 2] = 8; o2[k + 3] = 255; }
    }
    x.putImageData(out, 0, 0);
    cache[id] = c.toDataURL();
    return cache[id];
  };

  // ---------- container ----------
  function Inv(size){ this.slots = new Array(size); for (var i = 0; i < size; i++) this.slots[i] = null; }
  Inv.prototype.add = function(id, n, dur){
    var it = I[id]; if (!it) return n;
    var s = this.slots, i;
    if (it.st > 1) for (i = 0; i < s.length && n > 0; i++){ if (s[i] && s[i].id === id && s[i].n < it.st){ var t = Math.min(n, it.st - s[i].n); s[i].n += t; n -= t; } }
    for (i = 0; i < s.length && n > 0; i++){
      if (!s[i]){ var q = Math.min(n, it.st); s[i] = { id: id, n: q }; if (it.tool && it.tool.dur) s[i].d = dur !== undefined ? dur : it.tool.dur; n -= q; }
    }
    return n; // leftover
  };
  Inv.prototype.count = function(id){ var c = 0; this.slots.forEach(function(s){ if (s && s.id === id) c += s.n; }); return c; };
  Inv.prototype.has = function(req){ for (var k in req) if (this.count(k) < req[k]) return false; return true; };
  Inv.prototype.remove = function(id, n){
    for (var i = this.slots.length - 1; i >= 0 && n > 0; i--){ var s = this.slots[i]; if (s && s.id === id){ var t = Math.min(n, s.n); s.n -= t; n -= t; if (s.n <= 0) this.slots[i] = null; } }
    return n === 0;
  };
  Inv.prototype.spend = function(req){ for (var k in req) this.remove(k, req[k]); };
  Inv.prototype.move = function(a, b, other){
    // move slot a of this to slot b of other (or this)
    var dst = other || this, A = this.slots[a], B = dst.slots[b];
    if (!A || (dst === this && a === b)) return;
    if (B && B.id === A.id && I[A.id].st > 1){ var t = Math.min(A.n, I[A.id].st - B.n); B.n += t; A.n -= t; if (A.n <= 0) this.slots[a] = null; return; }
    dst.slots[b] = A; this.slots[a] = B;
  };
  Inv.prototype.firstFree = function(){ for (var i = 0; i < this.slots.length; i++) if (!this.slots[i]) return i; return -1; };
  Inv.prototype.toJSON = function(){ return this.slots; };
  Inv.prototype.load = function(arr){ for (var i = 0; i < this.slots.length; i++) this.slots[i] = (arr && arr[i] && I[arr[i].id]) ? arr[i] : null; };
  LZ.Inv = Inv;
})();

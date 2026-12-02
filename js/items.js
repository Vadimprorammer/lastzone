/* LAST ZONE - items, recipes, pixel icons, inventory container (Alpha 3.0: Russian, deeper crafting) */
'use strict';
(function(){
  // categories: res, food, tool, med, build, misc
  LZ.CATS = { all: 'Всё', res: 'Ресурсы', food: 'Еда', tool: 'Инструменты', med: 'Медицина', build: 'Постройки', misc: 'Разное' };
  var I = LZ.ITEMS = {
    wood:      { n: 'Древесина', cat: 'res', st: 40, d: 'Брёвна с поваленного дерева. Основной строительный материал.', ic: [['r',2,6,12,5,'#7a4a24'],['r',2,6,12,1,'#9a6a3a'],['c',13,8,2.5,'#c8a070'],['c',13,8,1,'#7a4a24']] },
    stick:     { n: 'Палки', cat: 'res', st: 40, d: 'Сухие палки. Топливо и основа для инструментов. Палку в руках можно превратить в дверной засов: наведите на дверь и нажмите взаимодействие.', ic: [['l',2,13,13,3,'#8a5a30',2],['l',4,14,12,6,'#6a4220',2],['l',9,6,11,2,'#8a5a30',1]] },
    stone:     { n: 'Камень', cat: 'res', st: 40, d: 'Твёрдый камень для инструментов и строительства.', ic: [['p',[3,12,5,6,10,4,14,8,13,13],'#8a8a84'],['p',[5,7,9,5,11,8],'#aaa9a2']] },
    leaves:    { n: 'Листья', cat: 'res', st: 40, d: 'Кровля для укрытий и растопка.', ic: [['p',[3,13,6,4,13,2,11,10],'#4e8a30'],['l',3,13,12,3,'#2e5a1a',1]] },
    fiber:     { n: 'Волокно', cat: 'res', st: 40, d: 'Растительное волокно. Верёвки, бинты, крепления.', ic: [['l',4,14,6,2,'#a8b860',1],['l',7,14,8,2,'#98a850',1],['l',10,14,11,3,'#b8c870',1],['l',3,9,13,8,'#c8b880',1]] },
    scrap:     { n: 'Металлолом', cat: 'res', st: 30, d: 'Ржавый металл. Нужен для гвоздей и лучших инструментов.', ic: [['r',2,8,9,5,'#7a6a5a'],['r',7,4,6,6,'#9a5a30'],['r',8,5,2,2,'#c07040']] },
    plank:     { n: 'Доски', cat: 'res', st: 40, d: 'Распиленная древесина. Основа мебели и модульного строительства.', ic: [['r',1,4,14,3,'#b08a58'],['r',1,8,14,3,'#a07a48'],['r',1,12,14,2,'#b08a58'],['l',1,7,15,7,'#6a4a28',1]] },
    rope:      { n: 'Верёвка', cat: 'res', st: 20, d: 'Скрученное волокно. Крепления для инструментов и построек.', ic: [['c',8,8,5,'#b8a060'],['c',8,8,3,'#1a1a14'],['c',8,8,2,'#a89050'],['l',12,11,15,15,'#b8a060',2]] },
    nails:     { n: 'Гвозди', cat: 'res', st: 60, d: 'Самодельные гвозди из металлолома.', ic: [['l',4,3,4,13,'#9aa0a8',2],['l',8,3,8,13,'#9aa0a8',2],['l',12,3,12,13,'#9aa0a8',2],['r',2,2,4,2,'#c0c8d0'],['r',6,2,4,2,'#c0c8d0'],['r',10,2,4,2,'#c0c8d0']] },
    resin:     { n: 'Смола', cat: 'res', st: 20, d: 'Редкая сосновая смола. Факелы горят дольше. Иногда остаётся после рубки сосны.', ic: [['c',8,9,4,'#d89a30'],['c',7,8,2,'#f0c060'],['p',[6,5,8,2,10,5],'#c08020']] },
    flint:     { n: 'Кремень', cat: 'res', st: 20, d: 'Редкий тёмный камень. Нужен для рабочего стола и инструментов.', ic: [['p',[3,11,6,4,12,3,14,9,9,14],'#4a4e58'],['p',[6,6,10,5,9,9],'#8a90a0']] },
    herb:      { n: 'Целебная трава', cat: 'res', st: 20, d: 'Редкое растение с жёлтыми цветками. Из неё делают травяные повязки.', ic: [['l',8,14,8,6,'#4f8a3c',1],['l',8,10,4,6,'#4f8a3c',1],['l',8,9,12,5,'#4f8a3c',1],['c',4,5,1.5,'#e8d060'],['c',12,4,1.5,'#e8d060'],['c',8,5,1.5,'#e8d060']] },
    cloth:     { n: 'Ткань', cat: 'res', st: 20, d: 'Обрывки брезента и одежды. Повязки и постельное.', ic: [['p',[2,4,14,3,13,13,3,12],'#7a8a6a'],['l',2,8,14,8,'#5a6a4a',1]] },
    berries:   { n: 'Ягоды', cat: 'food', st: 20, d: 'Лесные ягоды. Немного еды и влаги.', use: { hunger: 8, thirst: 4 }, ic: [['c',6,9,2.5,'#b0182a'],['c',10,10,2.5,'#c02030'],['c',8,6,2.5,'#901020'],['l',8,3,9,1,'#3a6a20',1]] },
    mushroom:  { n: 'Гриб', cat: 'food', st: 20, d: 'Сырой гриб. Есть сырым рискованно - лучше пожарить.', use: { hunger: 6, risk: [0.25, -8, 'Гриб оказался ядовитым!'] }, ic: [['r',7,8,3,6,'#e8dcc0'],['p',[2,9,8,3,14,9],'#9a5a30']] },
    mushroom_c:{ n: 'Жареный гриб', cat: 'food', st: 20, d: 'Безопасный и сытный.', use: { hunger: 15 }, ic: [['r',7,8,3,6,'#c8a070'],['p',[2,9,8,3,14,9],'#6a3a18']] },
    meat_raw:  { n: 'Сырое мясо', cat: 'food', st: 10, d: 'Сырое мясо. Пожарьте на костре.', use: { hunger: 10, risk: [0.45, -10, 'Вам плохо от сырого мяса'] }, ic: [['p',[2,8,6,3,13,5,14,11,8,14],'#b83a3a'],['c',11,6,1.5,'#f0e0d0']] },
    meat_c:    { n: 'Жареное мясо', cat: 'food', st: 10, d: 'Сытная горячая еда.', use: { hunger: 38, hp: 6 }, ic: [['p',[2,8,6,3,13,5,14,11,8,14],'#7a4020'],['c',11,6,1.5,'#f0e0d0']] },
    jerky:     { n: 'Вяленое мясо', cat: 'food', st: 10, d: 'Запас чужого охотника. Не портится.', use: { hunger: 30, thirst: -4 }, ic: [['p',[2,6,13,4,14,9,3,12],'#6a3018'],['l',4,8,12,6,'#8a4a28',1]] },
    water_raw: { n: 'Сырая вода', cat: 'food', st: 10, d: 'Вода из озера или реки. Лучше вскипятить.', use: { thirst: 22, risk: [0.3, -6, 'От сырой воды тошнит'] }, ic: [['r',5,4,6,10,'#5a7a6a'],['r',6,7,4,6,'#6a9a9a'],['r',6,2,4,2,'#3a3a2a']] },
    water_c:   { n: 'Чистая вода', cat: 'food', st: 10, d: 'Кипячёная питьевая вода.', use: { thirst: 40 }, ic: [['r',5,4,6,10,'#5a7a8a'],['r',6,7,4,6,'#7ac0e0'],['r',6,2,4,2,'#3a3a2a']] },
    canned:    { n: 'Консервы', cat: 'food', st: 10, d: 'Армейские консервы. Находка!', use: { hunger: 40, thirst: 6 }, ic: [['r',3,5,10,8,'#8a8a80'],['r',3,7,10,4,'#a03a2a'],['r',3,5,10,1,'#c0c0b8']] },
    bandage:   { n: 'Бинт', cat: 'med', st: 10, d: 'Перевязка: восстанавливает 25 здоровья.', use: { hp: 25 }, ic: [['r',3,6,10,5,'#e8e4d8'],['r',7,6,2,5,'#c03030'],['r',6,7,4,3,'#c03030']] },
    herbal:    { n: 'Травяная повязка', cat: 'med', st: 10, d: 'Ткань с целебной травой: +40 здоровья.', use: { hp: 40 }, ic: [['r',3,6,10,5,'#c8d0a8'],['r',5,7,6,3,'#5a9a3a'],['c',8,8,1.2,'#e8d060']] },
    medkit:    { n: 'Аптечка', cat: 'med', st: 5, d: 'Сильно восстанавливает здоровье.', use: { hp: 60 }, ic: [['r',2,4,12,9,'#d8d8d0'],['r',7,5,2,7,'#c02020'],['r',4,7,8,3,'#c02020']] },
    axe_stone: { n: 'Каменный топор', cat: 'tool', st: 1, d: 'Рубит деревья и откалывает камень. ЛКМ - удар.', tool: { kind: 'axe', dmg: 12, chop: 1, dur: 90 }, ic: [['l',3,14,10,4,'#8a5a30',2],['p',[8,2,13,3,14,8,10,7],'#8a8a84']] },
    axe_metal: { n: 'Металлический топор', cat: 'tool', st: 1, d: 'Прочный топор из металлолома. Рубит вдвое быстрее.', tool: { kind: 'axe', dmg: 18, chop: 2, dur: 220 }, ic: [['l',3,14,10,4,'#6a4220',2],['p',[8,2,14,2,14,9,10,7],'#b8c0c8']] },
    pick_stone:{ n: 'Каменная кирка', cat: 'tool', st: 1, d: 'Добывает с валуна по 2 камня за удар и иногда кремень.', tool: { kind: 'pick', dmg: 10, mine: 2, dur: 100 }, ic: [['l',8,15,8,5,'#8a5a30',2],['p',[2,6,8,3,14,6,8,5],'#8a8a84']] },
    pick_metal:{ n: 'Металлическая кирка', cat: 'tool', st: 1, d: 'По 3 камня за удар и частый кремень.', tool: { kind: 'pick', dmg: 15, mine: 3, dur: 240 }, ic: [['l',8,15,8,5,'#6a4220',2],['p',[2,6,8,2,14,6,8,5],'#c0c8d0']] },
    hammer:    { n: 'Молоток', cat: 'tool', st: 1, d: 'Нужен в инвентаре для гвоздей, мебели и модульного строительства.', tool: { kind: 'hammer', dmg: 8, dur: 200 }, ic: [['l',5,15,9,7,'#8a5a30',2],['r',6,2,8,4,'#7a7a74']] },
    spear:     { n: 'Деревянное копьё', cat: 'tool', st: 1, d: 'Оружие для охоты. Большая дальность удара.', tool: { kind: 'spear', dmg: 34, dur: 60 }, ic: [['l',2,14,12,4,'#8a5a30',1.5],['p',[11,5,14,2,13,6],'#8a8a84']] },
    spear_metal:{ n: 'Металлическое копьё', cat: 'tool', st: 1, d: 'Смертоносное копьё с металлическим наконечником.', tool: { kind: 'spear', dmg: 52, dur: 140 }, ic: [['l',2,14,12,4,'#6a4220',1.5],['p',[10,6,15,1,13,7],'#c8d0d8']] },
    torch:     { n: 'Факел', cat: 'tool', st: 5, d: 'Свет и тепло. В руках - светит; кнопкой взаимодействия ставится на землю или вешается на стену.', tool: { kind: 'torch', dmg: 6, dur: 300 }, ic: [['l',5,14,9,6,'#7a4a24',2],['c',10,4,2.5,'#f0a020'],['c',10,4,1.2,'#fff0a0']] },
    flask:     { n: 'Фляга', cat: 'tool', st: 1, d: 'Позволяет набирать воду (взаимодействие у водоёма).', tool: { kind: 'flask' }, ic: [['r',4,5,8,9,'#7a5a3a'],['r',6,2,4,3,'#5a3a2a'],['r',5,8,6,1,'#5a3a2a']] },
    note:      { n: 'Записка', cat: 'misc', st: 10, d: 'Чья-то записка. Прочитайте её (использовать), чтобы узнать о других местах.', use: { read: 1 }, ic: [['r',3,2,10,12,'#e8e0c8'],['l',5,5,11,5,'#5a5040',1],['l',5,8,11,8,'#5a5040',1],['l',5,11,9,11,'#5a5040',1]] },
    old_map:   { n: 'Старая карта', cat: 'misc', st: 5, d: 'Потрёпанная карта острова с пометками. Отмечает на вашей карте все интересные места.', use: { map: 1 }, ic: [['r',2,3,12,10,'#c8b888'],['l',4,6,9,10,'#8a4a2a',1],['c',10,6,1.5,'#b02020'],['l',2,8,14,8,'#a89868',1]] },
    kit_campfire:  { n: 'Костёр', cat: 'build', st: 5, build: 'campfire', d: 'Тепло, свет и готовка. Разместите в мире.', ic: [['l',3,13,13,10,'#7a4a24',2],['l',3,10,13,13,'#6a4220',2],['p',[5,10,8,2,11,10],'#f08020'],['p',[7,10,8,5,9,10],'#ffe060']] },
    kit_shelter:   { n: 'Укрытие', cat: 'build', st: 5, build: 'shelter', d: 'Простой навес из веток. Можно спать.', ic: [['p',[2,13,8,4,14,13],'#4e7a30'],['l',2,13,8,4,'#6a4220',1]] },
    kit_tent:      { n: 'Палатка', cat: 'build', st: 5, build: 'tent', d: 'Тёплая палатка. Сон и точка возрождения.', ic: [['p',[2,13,8,3,14,13],'#8a7a50'],['p',[6,13,8,7,10,13],'#3a3020']] },
    kit_wall:      { n: 'Частокол', cat: 'build', st: 10, build: 'wall', d: 'Секция частокола 3 м. В ней можно прорубить дверной или оконный проём.', ic: [['r',2,3,3,11,'#8a6a40'],['r',6,3,3,11,'#7a5a34'],['r',10,3,3,11,'#8a6a40'],['r',1,6,14,1,'#5a4020']] },
    kit_storage:   { n: 'Сундук', cat: 'build', st: 5, build: 'storage', d: 'Хранилище на 20 ячеек.', ic: [['r',2,5,12,8,'#7a5a34'],['r',2,5,12,2,'#5a3a20'],['r',7,7,2,2,'#c0a040']] },
    kit_workbench: { n: 'Верстак', cat: 'build', st: 5, build: 'workbench', d: 'Открывает сложные рецепты рядом с ним.', ic: [['r',1,5,14,3,'#8a6a40'],['r',2,8,2,6,'#6a4a28'],['r',12,8,2,6,'#6a4a28'],['r',5,2,5,3,'#8a8a84']] },
    kit_bed:       { n: 'Кровать', cat: 'build', st: 5, build: 'bed', d: 'Мягкая кровать. Полноценный сон, быстрое восстановление и точка возрождения.', ic: [['r',2,5,12,7,'#6a4a28'],['r',2,5,12,2,'#4a3020'],['r',3,6,10,4,'#c8b890'],['r',3,7,10,2,'#a08060']] },
    kit_door:      { n: 'Деревянная дверь', cat: 'build', st: 5, build: 'door', d: 'Вставляется в пустой дверной проём и сама выравнивается по нему. Открывается при подходе.', ic: [['r',4,2,8,13,'#7a5434'],['l',5,4,11,13,'#5a3a20',1],['r',10,8,1,2,'#2a2a28']] },
    kit_crate_small:{ n: 'Деревянный ящик', cat: 'build', st: 5, build: 'crate_small', d: 'Небольшой ящик на 10 ячеек.', ic: [['r',3,6,10,7,'#8a6a40'],['l',3,6,13,13,'#5a3a20',1],['l',13,6,3,13,'#5a3a20',1]] },
    kit_storage_big:{ n: 'Большое хранилище', cat: 'build', st: 2, build: 'storage_big', d: 'Улучшенное хранилище на 40 ячеек, окованное металлом.', ic: [['r',2,2,12,13,'#6a4a2c'],['r',2,6,12,1,'#8a8a84'],['r',2,11,12,1,'#8a8a84'],['r',7,7,2,2,'#c0a040']] },
    kit_shelf:     { n: 'Деревянная полка', cat: 'build', st: 5, build: 'shelf', d: 'Стеллаж на 12 ячеек. Отлично встаёт вплотную к стене.', ic: [['r',2,2,1,13,'#6a4a28'],['r',13,2,1,13,'#6a4a28'],['r',2,4,12,1,'#8a6a40'],['r',2,8,12,1,'#8a6a40'],['r',2,12,12,1,'#8a6a40']] },
    kit_table:     { n: 'Стол', cat: 'build', st: 5, build: 'table', d: 'Простой деревянный стол.', ic: [['r',1,5,14,2,'#8a6a40'],['r',2,7,2,7,'#6a4a28'],['r',12,7,2,7,'#6a4a28']] },
    kit_chair:     { n: 'Стул', cat: 'build', st: 5, build: 'chair', d: 'Простой деревянный стул.', ic: [['r',4,2,2,12,'#6a4a28'],['r',4,8,8,2,'#8a6a40'],['r',10,8,2,6,'#6a4a28']] },
    kit_workshop:  { n: 'Рабочий стол', cat: 'build', st: 2, build: 'workshop', d: 'Улучшенный верстак: работает как верстак и открывает продвинутые рецепты.', ic: [['r',1,5,14,3,'#9a7a4a'],['r',2,8,2,6,'#5a3a20'],['r',12,8,2,6,'#5a3a20'],['r',2,2,12,3,'#6a4a28'],['r',10,3,3,2,'#5a5a5a']] },
    kit_torch_floor:{ n: 'Напольный факел', cat: 'build', st: 5, build: 'torch_floor', d: 'Стойка с просмолённым факелом. Горит 15 минут, можно подкидывать палки.', ic: [['l',8,15,8,5,'#6a4626',2],['c',8,4,2.5,'#f0a020'],['c',8,4,1.2,'#fff0a0'],['l',5,15,11,15,'#5a3a20',1]] },
    kit_torch_wall:{ n: 'Настенный факел', cat: 'build', st: 5, build: 'torch_wall', d: 'Факел на кованом креплении. Вешается на стену, горит 15 минут.', ic: [['r',2,6,2,6,'#3a3a36'],['l',4,9,11,5,'#6a4626',2],['c',11,4,2.5,'#f0a020'],['c',11,4,1.2,'#fff0a0']] },
    kit_house:     { n: 'Собственный дом', cat: 'build', st: 1, build: 'house', d: 'Сборный дом 12 x 9 м: пол, стены, потолок, дверь и два окна. Внутри пусто - обустройте сами.', ic: [['p',[1,8,8,2,15,8],'#7a4a2a'],['r',3,8,10,7,'#8a6a44'],['r',6,10,3,5,'#4a3020'],['r',10,10,2,2,'#a0c0d0']] },
    kit_b_floor:   { n: 'Деревянный пол', cat: 'build', st: 20, build: 'b_floor', d: 'Плита пола 3 x 3 м на фундаменте. Соседние плиты стыкуются сами.', ic: [['r',1,6,14,6,'#8a6a40'],['l',1,9,15,9,'#5a3a20',1],['r',2,12,12,2,'#5a5048']] },
    kit_b_wall:    { n: 'Деревянная стена', cat: 'build', st: 20, build: 'b_wall', d: 'Стена 3 x 3 м. Сама встаёт на край пола и стыкуется со стенами.', ic: [['r',2,2,12,12,'#8a6a44'],['l',2,6,14,6,'#6a4a2c',1],['l',2,10,14,10,'#6a4a2c',1]] },
    kit_b_wall_r:  { n: 'Усиленная деревянная стена', cat: 'build', st: 20, build: 'b_wall_r', d: 'Стена с металлическими стяжками. Лучше держит тепло (+2° в доме).', ic: [['r',2,2,12,12,'#7a5a3a'],['r',2,4,12,1,'#4a4a48'],['r',2,11,12,1,'#4a4a48'],['r',7,2,2,12,'#4a4a48']] },
    kit_b_doorway: { n: 'Стена с дверным проёмом', cat: 'build', st: 20, build: 'b_doorway', d: 'Стена с проёмом 1,2 x 2,2 м под деревянную дверь.', ic: [['r',2,2,12,12,'#8a6a44'],['r',6,6,4,8,'#1a1a14']] },
    kit_b_window:  { n: 'Деревянная оконная рама', cat: 'build', st: 20, build: 'b_window', d: 'Стена с оконным проёмом: видно наружу, пролезть нельзя.', ic: [['r',2,2,12,12,'#8a6a44'],['r',5,5,6,5,'#a0c0d0'],['l',8,5,8,10,'#6a4a2c',1],['l',5,7,11,7,'#6a4a2c',1]] },
    kit_b_ceiling: { n: 'Потолок', cat: 'build', st: 20, build: 'b_ceiling', d: 'Плита потолка 3 x 3 м. Ложится на стены; сверху можно ходить. Защищает от дождя.', ic: [['r',1,4,14,4,'#7a5a38'],['r',3,8,2,6,'#6a4a2c'],['r',11,8,2,6,'#6a4a2c']] },
    kit_b_stairs:  { n: 'Деревянная лестница', cat: 'build', st: 10, build: 'b_stairs', d: 'Лестница на следующий этаж (занимает одну клетку).', ic: [['r',2,12,4,2,'#9a7a4a'],['r',5,9,4,2,'#9a7a4a'],['r',8,6,4,2,'#9a7a4a'],['r',11,3,3,2,'#9a7a4a']] },
    kit_b_pillar:  { n: 'Угловой столб', cat: 'build', st: 20, build: 'b_pillar', d: 'Опорный столб в узле сетки. На концах стен столбы появляются автоматически.', ic: [['r',6,1,4,14,'#6a4a2c'],['r',5,13,6,2,'#4a3020']] }
  };
  // req: consumed; st: station nearby (workbench | workshop | fire); tool: item that must be in the inventory; n: output count
  LZ.RECIPES = [
    { out: 'axe_stone', req: { stick: 2, stone: 3, fiber: 2 } },
    { out: 'spear', req: { wood: 2, stone: 1, fiber: 1 } },
    { out: 'bandage', req: { fiber: 3 } },
    { out: 'torch', req: { stick: 1, leaves: 2, fiber: 1 } },
    { out: 'flask', req: { wood: 2, fiber: 2 } },
    { out: 'rope', req: { fiber: 4 } },
    { out: 'hammer', req: { stick: 2, stone: 2, rope: 1 } },
    { out: 'pick_stone', req: { wood: 2, stone: 4, rope: 1 } },
    { out: 'herbal', req: { herb: 2, cloth: 1 } },
    { out: 'cloth', req: { fiber: 6 }, st: 'workbench' },
    { out: 'jerky', n: 2, req: { meat_raw: 2, fiber: 1 }, st: 'fire' },
    { out: 'kit_campfire', req: { stick: 5, wood: 3 } },
    { out: 'kit_shelter', req: { stick: 8, leaves: 10, fiber: 4 } },
    { out: 'kit_torch_floor', req: { wood: 1, stick: 2, fiber: 3, resin: 1 } },
    { out: 'kit_workbench', req: { wood: 6, stone: 4, stick: 4 } },
    { out: 'plank', n: 2, req: { wood: 1 }, st: 'workbench' },
    { out: 'nails', n: 4, req: { scrap: 1 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_wall', req: { wood: 4, stick: 2, fiber: 2 }, st: 'workbench' },
    { out: 'kit_tent', req: { stick: 6, leaves: 8, fiber: 8, wood: 2 }, st: 'workbench' },
    { out: 'kit_storage', req: { wood: 8, scrap: 2 }, st: 'workbench' },
    { out: 'kit_bed', req: { wood: 6, leaves: 8, fiber: 6, stick: 4 }, st: 'workbench' },
    { out: 'kit_torch_wall', req: { stick: 2, fiber: 2, scrap: 1, resin: 1 }, st: 'workbench' },
    { out: 'kit_door', req: { plank: 6, nails: 4, scrap: 1 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_crate_small', req: { plank: 4, nails: 2 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_shelf', req: { plank: 3, nails: 4 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_table', req: { plank: 4, nails: 4 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_chair', req: { plank: 2, nails: 2 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_b_floor', req: { plank: 4, nails: 2 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_b_wall', req: { plank: 4, nails: 2 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_b_doorway', req: { plank: 3, nails: 2 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_b_window', req: { plank: 3, nails: 2, stick: 2 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_b_ceiling', req: { plank: 4, nails: 2 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_b_stairs', req: { plank: 6, nails: 4 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_b_pillar', req: { wood: 1, nails: 1 }, st: 'workbench', tool: 'hammer' },
    { out: 'kit_workshop', req: { plank: 8, nails: 8, scrap: 4, flint: 2 }, st: 'workbench', tool: 'hammer' },
    { out: 'axe_metal', req: { scrap: 3, wood: 2, fiber: 2 }, st: 'workbench' },
    { out: 'spear_metal', req: { scrap: 2, wood: 2, fiber: 2 }, st: 'workbench' },
    { out: 'medkit', req: { bandage: 2, berries: 3, mushroom_c: 1 }, st: 'workbench' },
    { out: 'pick_metal', req: { scrap: 4, wood: 2, rope: 1, flint: 1 }, st: 'workshop' },
    { out: 'kit_b_wall_r', req: { plank: 4, wood: 2, nails: 4, scrap: 2 }, st: 'workshop', tool: 'hammer' },
    { out: 'kit_storage_big', req: { plank: 10, nails: 8, scrap: 4, rope: 2 }, st: 'workshop', tool: 'hammer' },
    { out: 'kit_house', req: { plank: 40, nails: 24, wood: 10, rope: 4 }, st: 'workshop', tool: 'hammer' },
    { out: 'meat_c', req: { meat_raw: 1 }, st: 'fire' },
    { out: 'mushroom_c', req: { mushroom: 1 }, st: 'fire' },
    { out: 'water_c', req: { water_raw: 1 }, st: 'fire' }
  ];
  // where each material comes from (shown in crafting and item details)
  LZ.SOURCES = {
    wood: 'Рубите деревья топором: сосна 3-4, дуб 5-6, сухое дерево 1-2',
    stick: 'Кучки веток на земле (2-4), кусты, нижние ветки деревьев (взаимодействие, 2 раза), поваленные деревья',
    stone: 'Мелкие камни на земле (2-3 шт.), валуны - топором или киркой',
    leaves: 'Кусты (2-4), нижние ветки сосны и дуба, поваленные деревья',
    fiber: 'Высокая светлая трава (2-3), туши оленя и волка',
    scrap: 'Кучи лома у дорог, разбитые машины, ящики',
    plank: 'Крафт у верстака: 1 древесина = 2 доски', rope: 'Крафт: 4 волокна', nails: 'Крафт у верстака (нужен молоток): 1 металлолом = 4 гвоздя',
    resin: 'Рубка сосен (часто остаётся смола), находки, ящики', flint: 'Редкие тёмные камни в горах, у реки и на пляже; валуны (кирка); пещеры',
    herb: 'Редкая трава с жёлтыми цветками в лиственном лесу', cloth: 'Палатки, рюкзаки, лагеря выживших, туши мутантов',
    berries: 'Кусты с красными ягодами (3-5)', mushroom: 'Грибы в лесу (1-2)', meat_raw: 'Охота: убейте животное и разделайте тушу',
    water_raw: 'Наберите флягой у озера или реки', bandage: 'Крафт: 3 волокна', mushroom_c: 'Пожарьте гриб на костре', canned: 'Ящики, машины, находки', water_c: 'Вскипятите сырую воду на костре; ящики',
    note: 'Находки, лагеря выживших', old_map: 'Редкая находка: рюкзаки, исследовательская станция'
  };
  LZ.STATION_NAMES = { workbench: 'Нужен верстак рядом', workshop: 'Нужен рабочий стол рядом', fire: 'Нужен горящий костёр рядом' };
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
  // a tool of a kind (hammer, axe, pick) anywhere in the inventory
  Inv.prototype.findTool = function(kind){ for (var i = 0; i < this.slots.length; i++){ var s = this.slots[i], d = s && I[s.id]; if (d && d.tool && d.tool.kind === kind) return s; } return null; };
  Inv.prototype.hasTool = function(kind){ return !!this.findTool(kind); };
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

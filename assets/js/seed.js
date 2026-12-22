/* 内置练习文章（公有领域古诗文 + 自撰短文） */
(function (global) {
  'use strict';

  var SEED = [
    {
      id: 'seed_yueyanglou',
      title: '岳阳楼记（节选）',
      category: '古文',
      source: '内置',
      text: '予观夫巴陵胜状，在洞庭一湖。衔远山，吞长江，浩浩汤汤，横无际涯，朝晖夕阴，气象万千，此则岳阳楼之大观也，前人之述备矣。然则北通巫峡，南极潇湘，迁客骚人，多会于此，览物之情，得无异乎？\n若夫淫雨霏霏，连月不开，阴风怒号，浊浪排空，日星隐曜，山岳潜形，商旅不行，樯倾楫摧，薄暮冥冥，虎啸猿啼。登斯楼也，则有去国怀乡，忧谗畏讥，满目萧然，感极而悲者矣。\n至若春和景明，波澜不惊，上下天光，一碧万顷，沙鸥翔集，锦鳞游泳，岸芷汀兰，郁郁青青。而或长烟一空，皓月千里，浮光跃金，静影沉璧，渔歌互答，此乐何极！登斯楼也，则有心旷神怡，宠辱偕忘，把酒临风，其喜洋洋者矣。'
    },
    {
      id: 'seed_lunyu',
      title: '论语·学而（选句）',
      category: '古文',
      source: '内置',
      text: '子曰：学而时习之，不亦说乎？有朋自远方来，不亦乐乎？人不知而不愠，不亦君子乎？\n子曰：温故而知新，可以为师矣。\n子曰：学而不思则罔，思而不学则殆。\n子曰：三人行，必有我师焉。择其善者而从之，其不善者而改之。\n子曰：知之者不如好之者，好之者不如乐之者。'
    },
    {
      id: 'seed_chunxiao',
      title: '春晓 · 静夜思',
      category: '古诗',
      source: '内置',
      text: '春眠不觉晓，处处闻啼鸟。夜来风雨声，花落知多少。\n床前明月光，疑是地上霜。举头望明月，低头思故乡。'
    },
    {
      id: 'seed_denggao',
      title: '登高',
      category: '古诗',
      source: '内置',
      text: '风急天高猿啸哀，渚清沙白鸟飞回。无边落木萧萧下，不尽长江滚滚来。万里悲秋常作客，百年多病独登台。艰难苦恨繁霜鬓，潦倒新停浊酒杯。'
    },
    {
      id: 'seed_sanwen1',
      title: '清晨的街角',
      category: '现代散文',
      source: '内置',
      text: '清晨六点，街角的面包店刚亮起灯。揉面的师傅把第一盘面包推进烤箱，玻璃窗上很快蒙了一层薄薄的水汽。骑车上班的人陆续经过，车铃清脆，像在给这座还没睡醒的城市打拍子。\n我习惯在这个时间出门买一杯豆浆。老板总记得我要少糖，还会顺手递来一张刚出炉的葱油饼。热腾腾的香气在冷空气里散开，一天的疲惫还没开始，就已经先被安抚了一半。\n城市并不总是匆忙的。只要你愿意早起半小时，就能看到它最安静的那一面。'
    },
    {
      id: 'seed_sanwen2',
      title: '关于专注',
      category: '现代散文',
      source: '内置',
      text: '专注不是把注意力锁死，而是学会快速回到正事上。走神十秒没关系，重要的是发现之后立刻回来，不责怪自己，也不顺着那个念头继续往下想。\n把任务拆小，是降低启动门槛最有效的办法。与其告诉自己今天要写完一份报告，不如说先写完前三行。门槛低到不需要下决心，行动自然就发生了。\n练习打字也是一样。准确率稳定之后，速度自然会跟上。急着求快，反而会在错误的键位上反复摔跤。'
    },
    {
      id: 'seed_pinyin_basic',
      title: '拼音基础：常用音节',
      category: '拼音练习',
      source: '内置',
      text: '中国北京上海广州深圳杭州南京西安成都重庆武汉长沙郑州济南青岛大连厦门福州合肥南昌昆明贵阳南宁海口拉萨乌鲁木齐呼和浩特。\n春夏秋冬东南西北上下左右前后里外中间。\n金木水火土日月星辰风云雨雪山川河海。'
    },
    {
      id: 'seed_english1',
      title: 'The Art of Slow Reading',
      category: '英文',
      source: '内置',
      text: 'Reading slowly is not a waste of time. When you slow down, you notice the shape of each sentence, the way a writer builds an argument, and the small choices that make a paragraph feel alive.\nSpeed comes later. First you need accuracy, then rhythm, then confidence. The same is true for typing: a steady hand beats a frantic one every single time.\nTry this today. Read one page without skimming, then write three sentences about what you learned. You will remember more than you expect.'
    },
    {
      id: 'seed_english2',
      title: 'Typing Practice Paragraph',
      category: '英文',
      source: '内置',
      text: 'The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs. How vexingly quick daft zebras jump!\nA good typing habit starts with posture. Sit up straight, keep your wrists level, and let your fingers rest on the home row. Do not look at the keyboard; trust your hands to find the keys.\nPractice for ten minutes every day, and your speed will climb faster than you think.'
    },
    {
      id: 'seed_mixed',
      title: '中英混排：产品说明',
      category: '中英',
      source: '内置',
      text: '本产品支持 USB Type-C 接口，充电功率最高 65W，电池容量 5000mAh。包装内含主机、电源适配器与说明书。\nThe device ships with firmware version 2.4.1. Please update to the latest release before first use. If the indicator light flashes red, hold the power button for 10 seconds to restart.\n如需技术支持，请发送邮件至 support@example.com，我们会在 24 小时内回复。'
    }
  ];

  global.DaziSeed = SEED;
})(window);

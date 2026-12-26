'use strict';
(() => {
  const { $, esc } = K;
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = mac ? '⌘' : 'Ctrl';
  const alt = mac ? 'Option' : 'Alt';
  const labels = { common: '通用', level:'关卡设计', graph: '关系画布', cycle: '核心循环', mapping: '操作映射', touch: '触屏' };

  // Each entry contains an action, the displayed gesture, instructions and optional search terms.
  const topics = {
    common: [
      [
        '工作台',
        [
          [
            '打开或关闭 Guide',
            '?',
            '在输入框外按问号。指南可移到另一侧，方便对照操作。',
            '帮助 快捷键 指南 Shift+/'
          ],
          ['撤销', mod + '+Z', '撤销上一步编辑。输入文字时使用文本框自己的撤销。'],
          ['重做', mod + '+Shift+Z', '也可以按 ' + mod + ' + Y。'],
          ['展开工作区', '', '点「专注」收起两栏，再点一次恢复。点两侧栏图标可单独展开。'],
          ['调整侧栏宽度', '← / →', '宽屏下拖动侧栏分隔线，或用 Tab 聚焦分隔线后按左右方向键。', '面板']
        ]
      ],
      [
        '工程与备份',
        [
          [
            '保存工程 JSON',
            mod + '+S',
            '工程会在本地自动保存。首次保存时选择文件，之后可直接写回。浏览器不支持原地保存时会下载。'
          ],
          ['交换工作区 JSON', '', '点工具栏的 JSON，按系统、框选实例、环路、控制方案或关卡范围导出。选择文件或粘贴后，预览变更并确认。', '增量 AI 规范'],
          ['恢复导入前的工程', '', '从「导入 / 导出 → 导入记录」选择快照。最近 20 份导入前快照会保留，手动快照不受影响。'],
          ['另存为 JSON', mod + '+Shift+S', '选择新的保存位置，保留原文件。'],
          [
            '备份完整工程',
            '',
            '从「导入 / 导出」选择「保存完整工程」，把工程和图片等素材一起打包成 .kapsule 文件。',
            '导出 归档 zip'
          ],
          [
            '回到历史版本',
            '',
            '在「导入 / 导出 → 工程快照」中创建快照。要回退时选中快照，再点「恢复所选」。',
            '版本 恢复'
          ]
        ]
      ]
    ],
    level:[
      ['平面编辑',[
        ['选择与框选','V','拖入已有胶囊或先点胶囊再点画布。点击库中数量逐个定位。按 Shift 加选，拖空白处框选。'],
        ['绘制','R / O / P / L / T','依次切换矩形、椭圆、多边形、直线和文字。连续点选顶点后按回车或点完成。选中后可拖控制柄。'],
        ['测量','M','选取端点测距。测量工具也可查看夹角和多边形面积。'],
        ['聚焦','F','适应所选或整关。按空格拖动平移，滚轮或双指缩放。按 '+alt+' 暂停吸附，Shift 限制方向。'],
        ['复制关卡实例',mod+'+D','复制保留源胶囊。可用 '+mod+'+C / V 跨空间层粘贴。右键或长按可复制为新胶囊。Delete 只移除所选关卡内容。'],
        ['编组',mod+'+G','一起移动所选对象。按 '+mod+'+Shift+G 取消编组，保留区域归属。'],
        ['局部覆盖','','在实例属性中修改单项，用恢复继承跟随胶囊当前值。设为默认前核对涉及关卡与数量。'],
        ['底图校准','','选中底图，点校准，再点图上两点并填写两点间的实际距离。'],
        ['触控','','点底部的胶囊库、工具或属性。单指拖动，双指平移缩放。长按打开菜单。']
      ]],
      ['规划与复用',[
        ['区域拓扑','','先在拓扑中新建区域并建立通路。选中待布置区域，点定位后回到平面放置。拖动节点不改变平面位置。'],
        ['世界拓扑','','为两关各建出入口，选目标入口、切换方式和返回条件。复制关卡时，外部连接默认停用。'],
        ['快捷栏','1–9','将胶囊或组合模板拖到快捷栏。拖到另一格可交换，拖出到画布可移出引用。手机点快捷栏，再用设置修改。'],
        ['批量放置','','在放置工具中选笔刷、直线、矩阵、沿路径或散布，确认预览后放置。整批可以一次撤销。'],
        ['筛选与替换','','在层级里筛选跨层对象。调整共同属性或核对不兼容项后替换胶囊。'],
        ['查找',mod+'+K','查找关卡、区域、实例、通路、路线、生成器、事件、玩家模型和方案。点导航可记住当前位置，点返回可回到上个位置。'],
        ['感知与遮挡','','选中敌人，打开「作用范围」。用虚线对照理论边界，用实色看障碍后的有效范围。可切换到本层叠加。'],
        ['巡逻与时间轴','Space','从实例绘制或引用路线。在预览里用空格播放与暂停，左右键前后移动 0.1 秒，按住 Shift 改为 1 秒。拖动时间轴回看停留与朝向。'],
        ['生成器','','选「生成」后在图上点一下，添加胶囊或组合模板。预览中沿用同一种子复现位置。点「转为固定」并确认才会写入实例。'],
        ['检查','','检查位置、路线与生成条件。点击问题可定位到受阻位置。窄屏可从导航进入。'],
        ['事件视图','','选中来源对象，在「交互与触发器」中设置条件、响应与作用目标。在事件链中点击门或机关可跳回平面。'],
        ['玩家路线方案','','从底部「方案」新建玩家模型，设置起点和资源。手绘路线，也可插入已有路线、交互、通路和等待。'],
        ['关卡走查','Space','空格播放或暂停。切换拓扑、路线或自由走查会保留进度。选择全知、当前视野、探索迷雾或双视角观察。'],
        ['自由移动','WASD / E','按 WASD、方向键或点目标移动，拖动地图平移。E 与最近对象交互。F 查看整层。'],
        ['寻路与检查','检查','按检查项定位到空间层。寻路按固定时刻估算，先点起点或终点再点地图。建议路线可单独保存。'],
        ['记录与验证','报告 / 用例','报告保存当时的走法和资源。要验证修改，按当前设计重跑用例。种子 7 的轻装潜行可试着先等待 2 秒。'],
        ['回退和重试','← / →','拓扑或路线走查用左右键单步，加 Shift 按事件跳转。点击日志或读存档点恢复旧状态。执行新操作会替换此后的历史。'],
        ['关卡快照','','在关卡导航中创建本关快照。恢复前核对共享胶囊的变化，也可以从快照另建一关。']
      ]],
      ['协作与交付',[
        ['局部交换','JSON','选择区域或选区，核对附带内容和边界通路。缺少的外部引用可在「导入记录」继续关联。'],
        ['交给外部 Agent','AI 任务','选中货舱，点「布置区域」。核对可改范围后复制或下载。当前会话可用「导入上次任务结果」核对返回来源和范围。'],
        ['核对修改','','在空间叠加、左右并排和变更清单之间切换。按区域或类型筛选，点对象定位。处理冲突并单独确认删除。'],
        ['离线交互稿','交付资料','选完整关卡，勾选所需视图和走查报告，下载 HTML。收件人可点图查看属性、播放巡逻和走查。局部交付会标明缺少的内容。'],
        ['引擎资源','','选中实例后展开「引擎资源」。同一胶囊可为不同引擎各存一个标识。在「交付资料」选引擎和每米对应的单位数，核对尚未对应的胶囊。']
      ]]
    ],
    cycle: [
      [
        '编辑环路',
        [
          [
            '新建与复用',
            '',
            '添加环路或阶段。左栏点 ＋ 把已有阶段加入当前环路，点 ✓ 移出。选择环路设置起点、层级、颜色和父环路。'
          ],
          ['画流转', '双击', '拖动阶段右侧圆点到下一阶段。双击曲线填写说明，右侧可改反馈、媒介和默认分支。'],
          ['引用与定位', '', '选中阶段后添加封闭系统和关键胶囊。点引用查看关系画布，再点核心循环返回。'],
          [
            '单步走查',
            '← / →',
            '从起点前进，遇到分支可在右栏改选。后退沿实际经过的路径。左栏闭环检查可定位问题。'
          ],
          ['离线展示', '', '从导入 / 导出选择只读展示，可组合三个工作区。']
        ]
      ]
    ],
    graph: [
      [
        '表达与整理',
        [
          ['关系说明', '双击', '双击关系写说明，按回车提交或 Esc 取消。在关系种类中可预览批量归并。'],
          ['实例角色', '', '选中画布实例填写角色。在分组面板设置外形。同源透视只显示跨系统辅助线。'],
          ['按系统整理', '', '勾选保留系统内部布局后整理，只平移各系统。']
        ]
      ],
      [
        '选择与视图',
        [
          ['切回选择模式', 'V', '在空白处拖动可框选多枚胶囊。'],
          ['增减选择', 'Shift+单击', '单击胶囊可加入或移出选择。按住 Shift 框选可追加。', '多选'],
          [
            '放置或定位胶囊',
            '双击',
            '拖入画布或右键「新增实例」可重复使用同一枚胶囊。双击未放置的胶囊可在中央放置。点击使用次数依次定位，拖至右下角从画布移除。',
            '查找'
          ],
          [
            '批量新建胶囊',
            '',
            '点「导入 / 导出 → 批量粘贴新建胶囊」，选择默认分组，每行粘贴一个名称。也可直接粘贴 Markdown 列表。',
            '导入 清单'
          ],
          [
            '批量改组',
            'Shift+单击',
            '在胶囊库多选胶囊，拖到目标分组，所有同源实例同步更新。也可以用 ' + mod + ' 加单击增减选择。',
            '多选 移动分组'
          ],
          ['平移画布', '空格+左键拖动', '也可以按住鼠标右键或中键拖动。', 'Space 移动'],
          ['缩放画布', '滚轮', '将指针放在想看的位置，滚动鼠标滚轮。', '放大 缩小'],
          ['适应画布', 'F', '调整视图，让画布内容回到视野中。', '居中 找回 复位']
        ]
      ],
      [
        '连线与系统',
        [
          ['建立连线', 'C', '选择默认关系，依次点击起点和终点。也可从胶囊边缘的圆点拖到另一枚胶囊。', '连接'],
          ['退出连线模式', 'Esc', '也可点右键。在选择模式下，Esc 可以清除选择。'],
          [
            '定义系统',
            '',
            '框选胶囊后点「定义为系统」。若提示跨边界关系，沿标出的连线检查选区，补选相关胶囊或调整关系。',
            '分组 闭包'
          ]
        ]
      ],
      [
        '复制与移除',
        [
          ['拖出副本', alt + '+拖动', '拖动选中的胶囊即可复制整组选区，保留选区内连线。'],
          [
            '复制选区',
            mod + '+D',
            '创建独立胶囊，保留选区内部连线与同源关系。若要一起复制操作映射，先勾选「复制时携带映射」。',
            '副本'
          ],
          ['复制和粘贴', mod + '+C', '选中画布胶囊后复制，再按 ' + mod + ' + V 粘贴。'],
          [
            '移除所选',
            'Delete',
            '也可按 Backspace。移除选中的实例及其连线，保留库中胶囊与映射。选中连线时删除连线，选中系统时解散系统。',
            '删除 退格'
          ]
        ]
      ]
    ],
    mapping: [
      [
        '绑定动作与道具',
        [
          [
            '建立映射',
            '拖放',
            '在左栏新建动作或道具，拖到键位、手柄按钮或触屏控件上。也可先点输入位，在属性中选择目标并点「绑定」。',
            '键鼠 手柄 按键'
          ],
          [
            '同一按键绑定多项',
            '',
            '例如 E 已有「对话」，再拖入「拾取」时选「追加」保留两条。选「替换全部」会替换该输入位现有映射。',
            '一键多用'
          ],
          [
            '搭配动作与道具',
            '',
            '点输入位，在「绑定目标」和「搭配」中各选一枚动作、道具，再点「绑定」。例如「投掷＋手雷」。'
          ],
          [
            '平移与缩放设备',
            '滚轮',
            '按住右键或中键拖动可平移，滚轮围绕指针缩放。点击左下角百分比可重置视图。',
            '复位 放大 缩小'
          ]
        ]
      ],
      [
        '组合键与触发方式',
        [
          [
            '同时按下多个键',
            '',
            '选中已有映射，点「编辑」或「覆盖」。将「输入结构」设为「组合输入」，选择起始输入位，用「添加成员」加入另一个键。例如左 Shift + E。重复键会合并。',
            '组合键 同按 快捷键'
          ],
          [
            '按顺序连招',
            '',
            '在「编辑 → 输入结构」中选「顺序输入」，依次添加后续输入。可以重复按同一个键，例如 A → A → B。',
            '顺序键 连按 序列'
          ],
          [
            '长按、双击或拖动',
            '',
            '在「触发方式」中选长按或双击，按需填时长、间隔，单位为秒。要描述从一个输入位拖到另一个，选择「输入结构 → 按键拖动」。',
            '时间 连击'
          ],
          [
            '设置同键条件',
            '',
            '编辑映射时填写「条件引用」或「附加条件」，再选择「同键判定」。数字越小的映射优先级越高。',
            '冲突 互斥'
          ],
          [
            '检查同时操作的负担',
            '',
            '用「＋ 操作组合」列出一起使用的动作，再点「查看负担」检查手指分配。这里用于评估操作难度，不会生成组合键绑定。',
            '手指 热力'
          ]
        ]
      ],
      [
        '场景与设备',
        [
          [
            '仅修改战斗场景',
            '',
            '先在通用场景把「对话」和「拾取」绑到 E。切换至战斗，点「拾取」的「覆盖」，把起始输入位改成 F。「对话」仍继承 E。',
            '场景继承 按键'
          ],
          [
            '停用与恢复继承',
            '',
            '对继承的映射点「停用」，只在当前层停用这一条。点「恢复继承」可撤掉本层修改，重新使用上层设置。',
            '重置'
          ],
          [
            '仅修改一种手柄',
            '',
            '选好场景和手柄型号，把编辑范围切到「仅此型号」，再覆盖映射。型号覆盖叠加在当前场景上。',
            '手柄型号'
          ],
          [
            '摇杆、扳机与背键',
            '',
            '展开「摇杆、方向与扳机」选输入位。编辑映射时在「高级输入参数」设阈值、方向细分。额外按键用「＋ 背键」或键鼠的「＋ 侧键」。'
          ],
          [
            '检查漏配与冲突',
            '',
            '在总览设置「必须映射」及适用平台、场景。继承的映射也算已配。用「只看缺失」筛选，或点底部「检查 → 定位」查看问题。',
            '缺失 检查映射'
          ]
        ]
      ]
    ],
    touch: [
      [
        '缩放控件',
        [
          [
            '等比例缩放',
            'Shift+拖角',
            '拖动任一角时按住 Shift 保持原宽高比。松开 Shift 继续自由缩放，默认固定对角。',
            '大小 比例锁 缩放手柄'
          ],
          ['从中心缩放', alt + '+拖角', '保持控件中心不动。可在拖动中途按下或松开。', '居中'],
          [
            '从中心等比例缩放',
            'Shift+' + alt + '+拖角',
            '同时按住两个键拖动任一角，中心和宽高比都保持不变。',
            '组合键'
          ],
          [
            '持续锁定比例',
            '',
            '选中控件，点属性里的「锁定比例」。拖角或在「位置与样式」里改宽、高时，另一边会同步变化。再次点击解锁。',
            '比例锁 触摸 宽高比'
          ],
          [
            '取消本次拖动',
            'Esc',
            '松手前按 Esc 恢复原状。松手之后可用 ' + mod + ' + Z 一次撤销整次拖动。',
            '取消缩放'
          ]
        ]
      ],
      [
        '移动与排列',
        [
          ['沿单轴移动', 'Shift+拖动', '从控件内部拖动，沿水平或垂直方向移动。', '水平 垂直 锁轴'],
          [
            '微调位置',
            '方向键',
            '选中控件后每次移动 1 个布局单位，按住 Shift 加方向键每次移动 10 个单位。',
            '上下左右 ← ↑ → ↓'
          ],
          ['增减选择', 'Shift+单击', '逐个点击控件加入或移出选区。点击空白处取消选择。', '多选'],
          [
            '对齐、等距与组合',
            '',
            '多选后展开「Shift 多选与对齐」。两项即可对齐，至少三项才能等距排列。组合后可以一起移动。',
            '分布 成组 解组'
          ],
          [
            '临时跳过吸附',
            alt + '+拖动',
            '先点「开启吸附」。拖动控件时按住 ' + alt + ' 可暂时跳过网格和对齐线。',
            '参考线'
          ],
          ['找回隐藏或锁定的控件', '', '在属性的「图层」列表选中控件，再点「显示」或「解锁」。', '无法移动']
        ]
      ],
      [
        '触控范围与设备适配',
        [
          [
            '分开调整显示和触控范围',
            '',
            '开启「触控范围」查看绿色区域。到「位置与样式」修改触控宽高和偏移。缩放外观时，触控范围保持原尺寸。',
            '热区 点击范围 命中框'
          ],
          [
            '仅调整当前设备',
            '',
            '预览目标屏幕后选「仅此设备」再移动或缩放。已有覆盖时，点「恢复设备继承」可重新使用通用布局。',
            '设备覆盖 通用布局'
          ],
          [
            '适配不同屏幕',
            '',
            '在通用布局中选中控件，打开「锚点适配」设置固定位置或比例缩放。用「并排预览」对比长屏和平板。',
            '横竖屏 安全区'
          ],
          [
            '配置技能轮盘',
            '',
            '添加技能轮盘，在「分区与范围」中设置扇区。选中具体扇区后绑定动作，用「静态阶段」预览瞄准或取消。',
            '扇形'
          ],
          [
            '设置手势区域',
            '',
            '添加滑动区或多指手势，再点「手势区域与轨迹」设置起点、终点和手指数。全屏手势可用「排除其他控件」避开按钮。',
            '滑动 双指'
          ],
          [
            '检查拇指触达与重叠',
            '',
            '在「握持参考」里开启「触达」「手指遮挡」或「重叠」。绿色为舒适区，橙色为伸展区。',
            '握持 热区'
          ],
          [
            '添加画面参照',
            '',
            '用「导入底图」放入游戏画面，用「＋ HUD」添加血条等显示元素。HUD 不参与映射。',
            '背景 图片'
          ]
        ]
      ]
    ]
  };

  function normalize(value) {
    return value
      .normalize('NFKC')
      .toLowerCase()
      .replace(/command|cmd|⌘|control|ctrl|⌃/g, 'ctrl')
      .replace(/option|alt|⌥/g, 'alt')
      .replace(/⇧/g, 'shift')
      .replace(/escape/g, 'esc')
      .replace(/backspace/g, '退格')
      .replace(/space/g, '空格')
      .replace(/等比例/g, '等比')
      .replace(/拖拽/g, '拖动')
      .replace(/[+\s]/g, '')
      .replace(/altshift/g, 'shiftalt');
  }

  K.createGuide = (applyPanels) => {
    const panel = $('#guide');
    const trigger = $('#btn-guide');
    const search = $('#guide-search');
    const tabs = $('#guide-sections');
    const results = $('#guide-results');
    const swap = $('#guide-side');
    let context = 'graph';
    let category = context;
    let side = 'right';

    tabs.innerHTML = Object.entries(labels)
      .map(([id, label]) => `<button class="seg-btn" data-guide="${id}">${label}</button>`)
      .join('');

    function render() {
      const words = search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
      const filtering = words.length > 0;
      for (const tab of tabs.children)
        tab.setAttribute('aria-pressed', String(!filtering && tab.dataset.guide === category));
      const sections = filtering
        ? [category, ...Object.keys(labels).filter((id) => id !== category)]
        : [category];
      let html = '';
      for (const id of sections) {
        for (const [topic, entries] of topics[id]) {
          let rows = '';
          for (const [action, keys, description, aliases = ''] of entries) {
            const terms = normalize(
              [labels[id], topic, action, keys, description, aliases, keys && '快捷键'].join(' ')
            );
            if (!words.every((word) => terms.includes(word))) continue;
            const caps = keys
              .split('+')
              .map((key) => '<kbd>' + esc(key) + '</kbd>')
              .join(' + ');
            rows += `<li><div><strong>${esc(action)}</strong>${keys ? '<span>' + caps + '</span>' : ''}</div>
              <p>${esc(description)}</p></li>`;
          }
          if (rows)
            html += `<section><h3>${filtering ? labels[id] + ' · ' : ''}${topic}</h3><ul>${rows}</ul></section>`;
        }
      }
      results.innerHTML =
        html || '<p class="guide-empty" role="status">没有找到相关操作。试试「缩放」「多选」或「继承」。</p>';
      results.scrollTop = 0;
    }
    function setSide(value) {
      side = panel.dataset.side = value;
      swap.textContent = side === 'left' ? '移到右侧' : '移到左侧';
      applyPanels();
    }
    function close() {
      if (panel.hidden) return;
      const restoreFocus = panel.contains(document.activeElement);
      panel.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      applyPanels();
      if (restoreFocus) trigger.focus();
    }
    function toggle() {
      if (!panel.hidden) return close();
      trigger.setAttribute('aria-expanded', 'true');
      panel.hidden = false;
      category = context;
      search.value = '';
      setSide(side);
      render();
      if (matchMedia('(pointer: fine)').matches) search.focus();
      else $('#guide-close').focus();
    }
    trigger.onclick = toggle;
    $('#guide-close').onclick = close;
    swap.onclick = () => setSide(side === 'left' ? 'right' : 'left');
    search.oninput = render;
    tabs.onclick = (e) => {
      if (!e.target.dataset.guide) return;
      category = e.target.dataset.guide;
      search.value = '';
      render();
    };
    document.addEventListener('keydown', (e) => {
      if (
        e.isComposing ||
        e.defaultPrevented ||
        $('#app').inert ||
        !$('#batch-modal').hidden ||
        document.querySelector('dialog[open], #device-viewport.transforming')
      )
        return;
      const inside = panel.contains(e.target);
      if (inside && e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (search.value) {
          search.value = '';
          render();
          search.focus();
        } else close();
        return;
      }
      if (inside && (e.code === 'Space' || e.key.startsWith('Arrow'))) e.stopPropagation();
      const question = ['?', '？'].includes(e.key) || (e.shiftKey && e.key === '/');
      if (
        !question ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (e.target !== search && e.target.closest('input,textarea,select,[contenteditable]'))
      )
        return;
      e.preventDefault();
      toggle();
    });
    return {
      get side() {
        return panel.hidden ? null : side;
      },
      close,
      sync(area, next) {
        if (panel.parentElement !== area) area.append(panel);
        if (context === next) return;
        context = category = next;
        if (!panel.hidden && !search.value) render();
      }
    };
  };
})();

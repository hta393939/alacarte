
const _pad = (v, n = 2) => {
  return String(v).padStart(n, '0');
};

/**
 * 全体で正規化した新しい配列を返す
 * @param {number[]} vec 
 * @returns 
 */
const _norm = vec => {
  let sum = 0.0;
  for (const v of vec) {
    sum += v ** 2;
  }
  const k = (sum > 0.0) ? 1 / Math.sqrt(sum) : 0;
  return vec.map(v => v * k);
};

/**
 * 
 * @param {[number,number,number]} vec 
 * @param {number} deg 
 * @returns 
 */
const _qvecaxis = (vec, deg) => {
  const ang = deg * Math.PI * 0.5 / 180;
  let cs = Math.cos(ang);
  let sn = Math.sin(ang);
  const ret = _norm(vec);
  ret.push(0, 0, 0, 0);
  ret[0] *= sn;
  ret[1] *= sn;
  ret[2] *= sn;
  ret[3] = cs;
  return ret;
};

/**
 * クォータニオンを取得
 * @param {number} index 0,1,2 
 * @param {number} deg 
 * @returns 
 */
const _qaxis = (index, deg) => {
  const ang = deg * Math.PI / 180 * 0.5;
  let cs = Math.cos(ang);
  let sn = Math.sin(ang);
  const ret = [0, 0, 0, cs];
  ret[index] = sn;
  return ret;
};

/**
 * クォータニオン積
 * @param {number[]} a 
 * @param {number[]} b 
 * @returns 
 */
const _qmul = (a, b) => {
  const rea = a[3];
  const reb = b[3];
  const ret = [
    a[0] * reb + b[0] * rea + a[1] * b[2] - a[2] * b[1],
    a[1] * reb + b[1] * rea + a[2] * b[0] - a[0] * b[2], 
    a[2] * reb + b[2] * rea + a[0] * b[1] - a[1] * b[0],
    rea * reb - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  return ret;
};
/** 新しい共役を返す */
const _qconj = (a) => {
  return [-a[0], -a[1], -a[2], a[3]];
};

/** q で v を回転 */
const _qrot = (q, v) => {
  if (v.length <= 3) {
    v.push(0);
  }
  const ret = _qmul(_qmul(q, v), _qconj(q));
  //console.log('_qrot', ret[3]);
  return ret;
};



class V3 {
  constructor(_x = 0, _y = 0, _z = 0) {
    this.x = _x;
    this.y = _y;
    this.z = _z;
  }
  length() {
    return Math.sqrt(this.x ** 2 + this.y ** 2 + this.z ** 2);
  }
  clone() {
    const ret = new V3(this.x, this.y, this.z);
    return ret;
  }
  asArray() {
    return [this.x, this.y, this.z];
  }
  /** @param {V3} b */
  dot(b) {
    return (this.x * b.x + this.y * b.y + this.z * b.z);
  }
  /** 破壊 */
  normalize() {
    const len = this.length();
    if (len != 0) {
      const k = 1 / len;
      this.x *= k;
      this.y *= k;
      this.z *= k;
    }
    return this;
  }
  /** 破壊 */
  add(b) {
    this.x += b.x;
    this.y += b.y;
    this.z += b.z;
    return this;
  }
  sub(b) {
    this.x -= b.x;
    this.y -= b.y;
    this.z -= b.z;
    return this;
  }
  /** 破壊 */
  mulk(k) {
    this.x *= k;
    this.y *= k;
    this.z *= k;
    return this;
  }
  /** 破壊 */
  addk(b, k) {
    this.x += b.x * k;
    this.y += b.y * k;
    this.z += b.z * k;
    return this;
  }
  distance(b) {
    return this.clone().sub(b).length();
  }

  /** 新しいインスタンス @param {number[]} q */
  appliedQ(q) {
    const rotp = _qmul(q, _qmul([this.x, this.y, this.z, 0], _qconj(q)));
    return new V3(rotp[0], rotp[1], rotp[2]);
  }
}

class Bone {
  constructor() {
    this.name = '';
    this.frame = 0;
    this.p = [0, 0, 0];
    this.q = [0, 0, 0, 1];
    /**
     * x,y, x,y 0-127
     */
    this.rs = [20, 20, 107, 107];
    this.xs = [20, 20, 107, 107];
    this.ys = [20, 20, 107, 107];
    this.zs = [20, 20, 107, 107];
    /**
     * morph only
     */
    this.weight = 0;

    this._wp = new V3();
    this._wq = [0, 0, 0, 1];
    /**
     * @type {Bone}
     */
    this._parent = null;
  }

  makeArray() {
    const r = this.rs;
    const x = this.xs;
    const y = this.ys;
    const z = this.zs;
    return [
      x[0], y[0], z[0], r[0], x[1], y[1], z[1], r[1],
      x[2], y[2], z[2], r[2], x[3], y[3], z[3], r[3],

            y[0], z[0], r[0], x[1], y[1], z[1], r[1],
      x[2], y[2], z[2], r[2], x[3], y[3], z[3], r[3], 1,

                  z[0], r[0], x[1], y[1], z[1], r[1],
      x[2], y[2], z[2], r[2], x[3], y[3], z[3], r[3], 1, 0,

                        r[0], x[1], y[1], z[1], r[1],
      x[2], y[2], z[2], r[2], x[3], y[3], z[3], r[3], 1, 0, 0,
    ];
  }

  /**
   * 親に従ってワールド姿勢を算出する
   */
  apply() {
    const parent = this._parent || new Bone();
    // _wp, _wq を更新する
    this._wq = _qmul(parent._wq, this.q);
    const lp = _qmul(this.q, _qmul([...this.p, 0], _qconj(this.q)));
    this._wp.add(new V3(lp[0], lp[1], lp[2]));
    return this;
  }

}

class MotionData {
  constructor() {
    this.header = {
      /**
       * 30char
       */
      magic: `Vocaloid Motion Data 0002\x00\x00\x00\x00\x00`,
      name: 'modelname',
    };
    /**
     * @type {Bone[]}
     */
    this.bones = [];
    /**
     * @type {Bone[]}
     */
    this.morphs = [];
  }
}

class Misc {
  static XAXIS = 0;
  static YAXIS = 1;
  static ZAXIS = 2;

  constructor() {
    this.param = {
      sec: 6,
      step: 10,
      repeatnum: 1,
      ampdeg: 90,
      maxframe: 300,
      loopsec: 1,
      seed: 1,
      motiontype: 1,
      crosstype: 1,
      usemirror: false,
      floorn: 2,
    };

    this.names = [
      //`center`, // en
      `b004tree`,
      `b006tree`,
      `b008tree`,
      `b010tree`,
      `b012tree`,
      `b015tree`,
      `b017tree`,
      `b019tree`,
      `b021tree`,
      `b023tree`,
    ];

    this.morphs = [
      'rmul',
      'gmul',
      'bmul',
    ];
  }

  /**
   * 初期化する
   */
  async initialize() {
    this.setListener();
  }

  seed(seed) {
    this.param.seed = seed;
  }

  /**
   * 
   * @returns {number} 0-32767
   */
  rnd() {
    let x = this.param.seed;
    const A = 214013;
    const C = 2531011;
    x = x * A + C;
    this.param.seed = x % (2 ** 32);
    {
      const el = document.getElementById('inseedview');
      if (el) {
        el.textContent = `${this.param.seed} ${new Date().toLocaleTimeString()}`;
      }
    }
    return ((Math.floor(x / 65536)) & 32767);
  }

  /**
   * 
   * @param {File} file 
   */
  async gzip(file) {
    const cs = new CompressionStream('gzip');
    const ab = await file.arrayBuffer();
    const stream = new Response(ab).body.pipeThrough(cs);
    const conv = await new Response(stream).arrayBuffer();
    console.log('compress', conv.byteLength);
    return conv;
  }

  /**
   * 
   * @param {File} file 
   */
  async ungzip(file) {
    const ds = new DecompressionStream('gzip');
    const ab = await file.arrayBuffer();
    const stream = new Blob([ab]).stream().pipeThrough(ds);
    const conv = await new Response(stream).arrayBuffer();
    console.log('uncompressed', conv.byteLength);
    return conv;
  }

  setListener() {
    const handleDrag = (ev, type) => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.dataTransfer.dropEffect = type;
    };
    {
      const el = window;
      el?.addEventListener('dragover', (ev) => {
        handleDrag(ev, 'none');
      });
      el?.addEventListener('drop', ev => {
        handleDrag(ev, 'none');
      });
    }
    {
      const el = document.getElementById('compress');
      el?.addEventListener('dragover', (ev) => {
        handleDrag(ev, 'copy');
      });
      el?.addEventListener('drop', async ev => {
        handleDrag(ev, 'copy');
        const file = ev.dataTransfer.files[0];
        const ab = await this.gzip(file);
        this.downloadFile(new Blob([ab]), `${file.name}.gz`);
      });
    }
    {
      const el = document.getElementById('decomp');
      el?.addEventListener('dragover', ev => {
        handleDrag(ev, 'copy');
      });
      el?.addEventListener('drop', async ev => {
        handleDrag(ev, 'copy');
        const re = /(?<base>.+)(?<ext>\..+)$/;
        const file = ev.dataTransfer.files[0];
        const ab = await this.ungzip(file);
        const m = re.exec(file.name);
        let name = `a.dat`;
        if (m) {
          name = `${m.groups['base']}`;
        }
        this.downloadFile(new Blob([ab]), name);
      });
    }

    for (const k in this.param) {
      const el = document.getElementById(k);
      const viewel = document.getElementById(`${k}view`);
      if (!el || !viewel) {
        continue;
      }
      const _update = () => {
        const val = Number.parseFloat(el.value);
        if (!Number.isFinite(val)) {
          return;
        }
        viewel.textContent = `${val}`;
      };
      el.addEventListener('input', () => {
        _update();
      });
      _update();
    }

    {
      const el = document.getElementById('gomotion1');
      el?.addEventListener('click', () => {
        this.downloadMotionRot();
      });
    }

    for (const k of [2, 3, 4,
      13, 14, 15, 16]) {
      const el = document.getElementById(`gomotion${k}`);
      el?.addEventListener('click', () => {
        this[`downloadMotion${k}`]();
      });
    }

    for (const k of ['x1', 'y1', 'z1']) {
      const el = document.getElementById(k);
      el?.addEventListener('input', () => {
        const degs = ['x1', 'y1', 'z1'].map(v => {
          const vel = document.getElementById(v);
          return Number.parseFloat(vel.value);
        });

        const q = _qmul(_qaxis(Misc.YAXIS, degs[1]),
          _qmul(_qaxis(Misc.XAXIS, degs[0]), _qaxis(Misc.ZAXIS, degs[2])));

        const result = this.calcRot(q);
        const str = [
          result.xrot,
          result.yrot,
          result.zrot,
        ].map(v => (v * 180 / Math.PI).toFixed(1)).join(', ');
        const viewel = document.getElementById('result3');
        viewel.textContent = str;
      });
    }

  }

  /**
   * 三角関数の値を返す
   * @param {number} topo 
   * @param {number} n 
   * @returns 
   */
  gettri(topo, n) {
    let v = (topo + 100 * n) % n;
    if (v === 0) { // 0deg
      return { cos: 1, sin: 0 };
    }
    if (v === n / 2) { // 180deg
      return { cos: -1, sin: 0 };
    }
    if (v === n / 4) { // 90deg
      return { cos: 0, sin: 1 };
    }
    if (v === n * 3 / 4) { // 270deg
      return { cos: 0, sin: -1 };
    }

    const q2 = Math.sqrt(0.5);
    if (v === n / 8) { // 45deg
      return { cos: q2, sin: q2 };
    }
    if (v === n * 3 / 8) { // 135deg
      return { cos: -q2, sin: q2 };
    }
    if (v === n * 5 / 8) {
      return { cos: -q2, sin: -q2};
    }
    if (v === n * 7 / 8) {
      return { cos: q2, sin: -q2 };
    }

    const ang = topo * 2 * Math.PI / n;
    return { cos: Math.cos(ang), sin: Math.sin(ang) };
  }

  /**
   * nの倍数にfloorする
   * @param {number} x 
   * @returns 
   */
  nfloor(x, n) {
    return Math.floor(x / n) * n;
  }

  gatherParam() {
    const ks = Object.keys(this.param);
    for (const key of ks) {
      const el = document.getElementById(`${key}`);
      if (!el) {
        continue;
      }
      const val = Number.parseFloat(el.value);
      if (!Number.isFinite(val)) {
        this.param[key] = el.checked;
        continue;
      }
      this.param[key] = val;
    }
    return this.param;
  }

  /**
   * 
   */
  async downloadMotion_keep() {
    console.log('downloadMotion keep');
    const param = this.gatherParam();
    const motionData = new MotionData();

    const deg1 = 90;
    const poses = {
      p0: [deg1, -deg1, -deg1, deg1, 0],
      p1: [0, 0, 0, 0, 0],
      pt: [0, 0, 0, 0, 0],
    };

    { // モーション
      for (let i = 0; i <= 3; ++i) {
        let frame = i * 10;
        for (let j = 0; j <= 4; ++j) {
          const obj = new Bone();
          obj.frame = frame;
          obj.name = `b0${15 + j * 2}tree`;

          let sgn = (((j + i) & 1) !== 0) ? -1 : 1;

          switch (j) {
          case 0:
            obj.q = _qaxis(2, 90 * sgn);
            break;
          case 1:
            obj.q = _qaxis(2, 90 * sgn);
            break;
          case 2:
            obj.q = _qaxis(2, 90 * sgn);
            break;
          case 3:
            obj.q = _qaxis(2, 90 * sgn);
            break;
          case 4:
            obj.q = _qaxis(2, 90 * sgn);
            break;
          }

          motionData.bones.push(obj);
        }
      }

    }
    {
      
    }

    const ab = await this.makeFile(motionData);
    this.downloadFile(new Blob([ab]), `a.vmd`);
  }

  /**
   * 
   */
  async downloadMotionRot() {
    console.log('downloadMotionRot');
    const param = this.gatherParam();
    const motionData = new MotionData();
    /**
     * 半径度
     */
    const deg1 = 6;
    const poses = {
      p0: [deg1, -deg1, -deg1, deg1, 0],
      p1: [0, 0, 0, 0, 0],
      pt: [0, 0, 0, 0, 0],
    };

    { // モーション
      const len = 20;
      for (let i = 0; i <= len; ++i) {
        let frame = i * 1;
        let topo = (i % len) / len;
        const ang = topo * Math.PI * 2;
        for (let j = 0; j <= 1; ++j) {
          const obj = new Bone();
          obj.frame = frame;
          obj.name = ['右胸', '左胸'][j];

          let sgn = ((j & 1) === 0) ? 1 : -1;

          const xq = _qaxis(Misc.XAXIS, deg1);
          const circleq = _qvecaxis(
            [
              Math.cos(ang * sgn),
              Math.sin(ang * sgn),
              0,
              0,
            ],
            deg1);
          obj.q = _qmul(xq, circleq);

          motionData.bones.push(obj);
        }
      }

    }
    const ab = await this.makeFile(motionData);
    this.downloadFile(new Blob([ab]), `rot_${deg1}.vmd`);
  }

  /**
   * 
   */
  async downloadMotion2() {
    console.log('downloadMotion2');
    const param = this.gatherParam();
    const motionData = new MotionData();

    const { step, repeatnum, ampdeg, maxframe, seed } = param;

    const filename = `u2_${seed}.vmd`;

    let deg1 = ampdeg;
    let deg2 = ampdeg;
    const poses = {
      p0: [deg1, -deg1, -deg1, deg1, 0],
      p1: [0, 0, 0, 0, 0],
      pt: [0, 0, 0, 0, 0],
    };

//// モーション
    for (let n = 0; n < repeatnum * 0 + 11; ++n) {
      let keydurs = [8, 8, 8, 6];
      let keyoffsets = [0];
      for (let i = 0; i < keydurs.length; ++i) {
        let val = keydurs[i];
        keyoffsets.push(keyoffsets[keyoffsets.length - 1] + val);
      }

      const kon = keyoffsets.length;
      for (let i = 0; i <= kon; ++i) {
        if (i === kon && n < repeatnum -1) {
          continue;
        }
        let frame = n * 30 + keyoffsets[i];
        if (frame > maxframe) {
          break;
        }

        // Y +++ 21
        // Y -+- 90
        const subbones = [
          `b006tree`,
          `b008tree`, // backward
          `b010tree`,
          `b012tree`, // top

          `b017tree`,
          `b019tree`, // forward
          `b021tree`,
          `b023tree`, // top
        ];
        /**
         * upper degs
         */
        let degs = [
          21, 21, 21, 21, -90, -90, +90, -90
        ];

        for (let j = 0; j < 8; ++j) { // ボーンループ
          const obj = new Bone();
          obj.frame = frame;
          //obj.name = `b0${15 + j * 2}tree`;
          obj.name = subbones[j];

          let sgn1 = 0;
          let sgn2 = 0;
          if ((i & 1) === 0) { // even
            sgn2 = (i === 0 || i === 4 || i === 8) ? 1 : -1;
          } else { // odd
            sgn1 = (i === 1 || i === 5 || i === 9) ? 1 : -1;
          }

          const q2 = _qaxis(Misc.YAXIS, degs[j]);
          switch (j) {
          case 0:
            obj.q = _qaxis(Misc.ZAXIS, -deg1 * sgn2);
            break;
          case 1:
            obj.q = _qaxis(Misc.ZAXIS, -deg1 * sgn1);
            break;
          case 2:
            obj.q = _qaxis(Misc.ZAXIS, deg1 * sgn2);
            break;
          case 3:
            obj.q = _qaxis(Misc.ZAXIS, deg1 * sgn1);
            break;

          case 4:
            obj.q = _qaxis(Misc.ZAXIS, -deg1 * sgn2);
            break;
          case 5:
            obj.q = _qaxis(Misc.ZAXIS, -deg1 * sgn1);
            break;
          case 6:
            obj.q = _qaxis(Misc.ZAXIS, deg1 * sgn2);
            break;
          case 7:
            obj.q = _qaxis(Misc.ZAXIS, deg1 * sgn1);            
            break;
          }
          obj.q = _qmul(obj.q, q2);

          motionData.bones.push(obj);
        }
      }

    }
    { // 表情無し
    }

    const ab = await this.makeFile(motionData);
    this.downloadFile(new Blob([ab]), filename);
  }

  /**
   * topology challenge
   * トポロジーが違うとフレームが違うのでかなりめんどいな...
   */
  async downloadMotion3() {
    console.log('downloadMotion3');
    const na = Number.NaN;

    const param = this.gatherParam();
    const {
      step, loopsec, repeatnum, ampdeg, maxframe,
      seed,
      usemirror,
      floorn, // 1 or 2 or 6
      motiontype,
      crosstype,
    } = param;
    // 1 or 2 or 6

    /**
     * 1ループフレーム数。30, 60 など
     */
    let lfn = 30 * loopsec;

    const crossaxis = Misc.YAXIS;
    const motionaxis = Misc.ZAXIS;

    //// モーション
    let boneNum = 10;
    for (let lr = 0; lr < (usemirror ? 2 : 1); ++lr) {
      const motionData = new MotionData();

      const lrstrs = ['l', 'r', ''];
      const seed16 = seed.toString(16).padStart(8, '0');
      const filename = `m3${crosstype}_${lfn}_${floorn}_${lrstrs[usemirror ? lr : 2]}${seed16}.vmd`;
      const lrsgn = [1, -1][lr];

      const subbones = [
        { name: `b004tree` },
        { name: `b006tree` },
        { name: `b008tree` }, // backward
        { name: `b010tree` },
        { name: `b012tree` }, // top

        { name: `b015tree` },
        { name: `b017tree` },
        { name: `b019tree` }, // forward
        { name: `b021tree` },
        { name: `b023tree` }, // top
      ];
      const motiondegs = [
        [ampdeg,  ampdeg,ampdeg,ampdeg,ampdeg, ampdeg, ampdeg,ampdeg,ampdeg,ampdeg],
        [ampdeg,  ampdeg,ampdeg,ampdeg,ampdeg, ampdeg, ampdeg,ampdeg,ampdeg,ampdeg],
        [ampdeg,  ampdeg,ampdeg,ampdeg,ampdeg, ampdeg, ampdeg,ampdeg,ampdeg,ampdeg * 2],
        [ampdeg,  ampdeg,ampdeg,ampdeg,ampdeg, ampdeg, ampdeg,ampdeg,ampdeg,ampdeg * 3],
        [ampdeg,  ampdeg,ampdeg,ampdeg,ampdeg, ampdeg, ampdeg,ampdeg,ampdeg,ampdeg * 4],
        [ampdeg,  ampdeg,ampdeg,ampdeg,ampdeg, ampdeg, ampdeg,ampdeg,ampdeg,ampdeg * 5],
      ];
      /**
       * 垂直軸度数
       */
      const crossdegs = [
        [na,  0,  0,  0,  0,  na,   0,   0,   0,   0 ],
        [na, 21, 21, 21, 21,  na, -90, -90, +90, -90 ], // upper degs
        [na, na, na, na, na, +90, -90, -90, +90, -21 ], // lower degs
        [na, na, na, na, na,   0,   0,   0,   0,   0 ], // plane
        [na, na, na, na, na,  na,  na,  na,   0,   0 ], // 2
        [na, na, na, na, na, +90, -90, -90, +90, -90 ], // upper degs thin
      ];

      /**
       * 位相用乱数の候補数
       */
      const rn = Math.floor(lfn / 2 / floorn);
      const bkvs = [];
      for (let i = 0; i < boneNum; ++i) {
        let kvs = [];
        // トポロジーの決定

        let rv = 0;
        while (rv === 0 || rv === lfn * 0.5) {
          const val = this.rnd() % rn; // 0 と lfn * 0.5 は個数が変わってめんどいので
          rv = val * floorn;
        }
        const inc = (this.rnd() % 2) * 2 - 1;
        //console.log('rv', rv);

        // cos が減少していく範囲なら true
        const halfAdd = this.nfloor(lfn * 0.5, floorn);
        if (inc < 0) {
          const t1 = lfn * 0.5 - rv;
          const cs = this.gettri(t1, lfn);
          kvs.push({ key: 0, val: cs.cos });

          kvs.push({ key: t1, val: -1 });
          kvs.push({ key: t1 + halfAdd, val: 1 });
          //kvs.push({ key: lfn, val: cs.cos });
        } else {
          const t1 = lfn - rv;
          const cs = this.gettri(t1, lfn);
          kvs.push({ key: 0, val: cs.cos });

          kvs.push({ key: t1, val: 1 });
          kvs.push({ key: t1 + halfAdd, val: -1 });
          //kvs.push({ key: lfn, val: cs.cos });
        }

        bkvs.push(kvs);
      }
      console.log('rn', rn, 'bkvs', bkvs);

      for (let j = 0; j < boneNum; ++j) { // ボーンループ
        /**
         * ボーンごと key, val
         */
        const kvs = bkvs[j];
        const kon = kvs.length;
        for (let n = 0; n < 21; ++n) { // ループグループ。(30 or 60) * 21 あれば十分

          for (let i = 0; i < kon; ++i) {
            const kv = kvs[i];
            let frame = n * lfn + kv.key;
            if (frame > maxframe) {
              break;
            }

            let obj = new Bone();
            obj.frame = frame;
            obj.name = subbones[j].name;

            const motiondeg = motiondegs[motiontype][j];
            const crossdeg = crossdegs[crosstype][j];
            if (!Number.isFinite(crossdeg)) {
              continue;
            }
            const q2 = _qaxis(crossaxis, crossdeg);
            obj.q = _qaxis(motionaxis, motiondeg * kv.val * lrsgn);
            obj.q = _qmul(obj.q, q2);
            motionData.bones.push(obj);
          }
        }

      }

      {} // 表情無し

      // 再ソートいらない
      const ab = await this.makeFile(motionData);
      this.downloadFile(new Blob([ab]), filename);
    }
    console.log('downloadMotion3 end');
  }


  /**
   * 正計算する
   * @param {number} deg 倒れる量プラスで
   * @param {number} forward 進む量プラスで
   * @param {number} height 目標高さ
   */
  resolve(deg, forward, height) {
    // 全ての親からのセンターの相対位置
    const centerdiff = new V3(0, 8, 0);
    // 目標地点のワールド位置
    const targetwp = new V3(0, 9.8, -0.3); // -0.4 とか -0.6
    // センターから目標へのベクトル
    const rv = targetwp.sub(centerdiff);

    // ワールド
    const targetp = new V3(0, height, -forward);
    // ワールド
    const rootp = new V3(0, 0, -forward);
    const centerwd = -deg;

    // rv を deg だけ倒した(符号は-deg)ベクトルを計算
    const apv = rv.appliedQ(_qaxis(Misc.XAXIS, centerwd));

    // 場所を算出
    const centerwp = targetp.clone().sub(apv);
    const centerlp = centerwp.clone().sub(centerdiff).sub(rootp);

    const centerldeg = centerwd;

    const ret = {
      rootp,
      centerldeg,
      centerlp,
    };
/*
    console.log(`rv`, rv);
    console.log(`apv`, apv),
    console.log(`centerwp`, centerwp);
    console.log(`centerlp`, centerlp);
*/
    return ret;
  }

  /**
   * fw bw
   * 全ての親 0,0,0
   * 全->センター 0,8,0
   * センター->上半身 0, 11.8375, 0
   * 上半身２ 0, 13.8625, 0
   * センター->下半身 0, 10.7125, 0
   * 全て->左足ＩＫ  1.133447, 1.1625, 0.01978527
   * 全て->右足ＩＫ -1.133448, 1.1625, 0.01978525
   * 左足ＩＫ->左つま先  1.14111, 0, -1.3
   * 右足ＩＫ->右つま先 -1.14111, 0, -1.3
   * 対象1: 
   * 対象2: 
   */
  async downloadMotion4() {
    console.log('downloadMotion4');
    const na = Number.NaN;

    const param = this.gatherParam();
    const {
      loopsec, ampdeg,
      floorn, // 1 or 2 or 6
      crosstype,
    } = param;
    let maxframe = param.maxframe;
    maxframe = 120;

    /** 1ループフレーム数。30, 60 など */
    let lfn = 30 * loopsec;

    //// モーション
    let boneNum = 10;
    {
      const motionData = new MotionData();
      const filename = `mb${crosstype}_${lfn}_${floorn}.vmd`;

      const subbones = [
        { name: `全ての親`, wpos: [0,0,0] },
        { name: `センター`, wpos: [0,8,0] },

        { name: `左足ＩＫ`, wpos: [ 1.133447, 1.1625, 0.01978527] },
        { name: `右足ＩＫ`, wpos: [-1.133448, 1.1625, 0.01978525] },

        { name: `左つま先ＩＫ`, wpos: [ 1.14111, 0, -1.3] },
        { name: `右つま先ＩＫ`, wpos: [-1.14111, 0, -1.3] },

        { name: `上半身`, wpos: [0, 11.8375, 0]  },
        { name: `上半身２`, wpos: [0, 13.8625, 0]  },
        { name: `下半身`, wpos: [0, 10.7125, 0]  },

        { name: `_target`, wpos: [0, 9.5, -0.5]  },
        //{ name: `頭`, wpos: [0, 16.84375, 0]  },
      ];
      /** 垂直軸度数 */
      const crossdegs = [
        [ 0,  0,  0,  0, na,  na,  na,  na,  na,  na ], // first try
        [ 0,  0,  0,  0,  0,   0,   0,   0,   0,  na ], // bone full
        [na, na, na, na, na, +90, -90, -90, +90, -21 ], // lower degs
        [na, na, na, na, na,   0,   0,   0,   0,   0 ], // plane
        [na, na, na, na, na,  na,  na,  na,   0,   0 ], // 2
        [na, na, na, na, na, +90, -90, -90, +90, -90 ], // upper degs thin
      ];

      let onestep = 4;
      let targetHeight = 5;

      for (let j = 0; j < boneNum; ++j) { // ボーンループ

        for (let n = 0; n < 21; ++n) { // ループグループ。(30 or 60) * 21 あれば十分
          for (let i = 0; i < lfn; ++i) {
            let frame = n * lfn + i;
            if (frame > maxframe) {
              break;
            }

            const lfn5 = lfn * 0.5;

            let forward = onestep * n;
            let subt = i / lfn5;
            let deg = 0;
            if (i >= lfn5) {
              subt -= 1;
              subt *= 30 / 24;
              deg = 60 * (1 - subt) + 30 * subt;
              forward += onestep * subt;
            } else {
              subt *= 30 / 24;
              deg = 30 * (1 - subt) + 60 * subt;
            }
            const result = this.resolve(deg, forward, targetHeight);

            let obj = new Bone();
            obj.frame = frame;
            obj.name = subbones[j].name;

            let isLeft = false;
            switch (obj.name) {
            case '全ての親':
              obj.p = result.rootp.asArray();
              obj.q = [0, 0, 0, 1];
              break;
            case 'センター':
              obj.p = result.centerlp.asArray();
              obj.q = _qaxis(Misc.XAXIS, result.centerldeg);
              break;

            case '左足ＩＫ':
              isLeft = true;
            case '右足ＩＫ':
              if (frame !== 0) { // 一旦先頭だけ
                continue;
              }
              obj.p = [6, -5, -2];
              obj.p[0] = (isLeft ? 1 : -1) * 6;
              obj.q = [0, 0, 0, 1];
              break;

            default:
              break;
            }

            //const motiondeg = motiondegs[motiontype][j];
            const crossdeg = crossdegs[crosstype][j];
            if (!Number.isFinite(crossdeg)) {
              continue;
            }
            //const q2 = _qaxis(crossaxis, crossdeg);
            //obj.q = _qaxis(motionaxis, 60.0); // TODO: 
            //obj.q = _qmul(obj.q, q2);
            //obj.p = new V3().asArray(); // TODO: 
            motionData.bones.push(obj);
          }
        }

      }

      {} // 表情無し

      // 再ソートいらない
      const ab = await this.makeFile(motionData);
      this.downloadFile(new Blob([ab]), filename);
    }
    console.log('downloadMotion4 end');
  }


  /**
   * 
   */
  async downloadMotion13() {
    console.log('downloadMotion13');
    const param = this.gatherParam();
    const motionData = new MotionData();

    const { step, repeatnum, ampdeg, maxframe, seed, usemirror } = param;

    const filename = `pend13_${ampdeg}_${seed}${usemirror ? 'mi' : ''}.vmd`;

    //// モーション
    {
      for (let i = 0; i <= 15; ++i) {
        let frame = i * 2;

        // Y
        const subbones = [
          `b022effleaf`,
          `b020effleaf`, // 
          `b018effleaf`,
          `b016effleaf`, // 
          `b003effleaf根っこ`, // #4
          `b005effleaf`,
          `b007effleaf`, // 
          `b009effleaf`,
          `b011effleaf`, // 
        ];
        const DEG1 = ampdeg;
        /** upper degs */
        let degs = [
          DEG1, DEG1, DEG1, DEG1, 0, DEG1, DEG1, DEG1, DEG1,
        ];

        const reso = 240;
        const addbone = 240 / 8; // 30
        const addframe = 240 / 15; // 16

        for (let j = 0; j < subbones.length; ++j) { // ボーンループ
          if (j === 4) {
            continue;
          }

          const obj = new Bone();
          obj.frame = frame;
          obj.name = subbones[j];

          let tick = addframe * i + addbone * j;
          let deg = degs[j] * Math.sin(Math.PI * 2 * tick / reso);
          if (usemirror) {
            deg = -deg;
          }

          //const q2 = _qaxis(Misc.YAXIS, deg);
          obj.q = _qaxis(Misc.YAXIS, deg);

          //obj.q = _qmul(obj.q, q2);

          motionData.bones.push(obj);
        }
      }

    }
    { // 表情無し
    }

    const ab = await this.makeFile(motionData);
    this.downloadFile(new Blob([ab]), filename);
  }

  /**
   * 8x3 = 24 箇所に対して市松で+-回転させる
   * 
   */
  async downloadMotion14() {
    console.log('downloadMotion14');
    const param = this.gatherParam();

    const { step, repeatnum, ampdeg, maxframe, seed, usemirror } = param;

    //// モーション
    {
      // 8個 Y
      const subbones = [
        `b022effleaf`,
        `b020effleaf`, // 
        `b018effleaf`,
        `b016effleaf`, // 
        //`b003effleaf根っこ`, // #4
        `b005effleaf`,
        `b007effleaf`, // 
        `b009effleaf`,
        `b011effleaf`, // 
      ];

      const oddeven = [[], []];
      for (let j = 0; j < 12; ++j) {
        // 分母 24 に対する
        let topo = j * 2 + (j >= 6 ? 1 : 0);
        topo = topo * 360 / 24;

        oddeven[0].push({topo, sign:  1});
        oddeven[1].push({topo, sign: -1});
      }

      // 一通り入れ替え型
      for (let i = 0; i < 2; ++i) {
        const n = oddeven[i].length;
        for (let j = 0; j < n; ++j) {
          const target = this.rnd() % n;
          const temp = oddeven[i][target];
          oddeven[i][target] = oddeven[i][j];
          oddeven[i][j] = temp;
        }
      }
      console.log('長さ', oddeven[0].length, oddeven[1].length);

      const infos = [new Array(8), new Array(8), new Array(8)];
      for (let m = 0; m < 3; ++m) {
        for (let i = 0; i < 8; ++i) {
          let isOdd = ((m & 1) + i) & 1;
          infos[m][i] = oddeven[isOdd].splice(0, 1)[0];
        }
      }
      console.log('rest', oddeven);

      for (let m = 0; m < 3; ++m) {
        const motionData = new MotionData();

        for (let i = 0; i <= 15; ++i) {
          let frame = i * 2;

          const DEG1 = ampdeg;
          /** upper degs */
          let degs = [
            DEG1, DEG1, DEG1, DEG1, DEG1, DEG1, DEG1, DEG1,
          ];

          const addframe = 360 / 15; // 24

          for (let j = 0; j < subbones.length; ++j) { // ボーンループ
            const obj = new Bone();
            obj.frame = frame;
            obj.name = subbones[j];

            const info = infos[m][j];

            const rotAng = (info.topo
              + addframe * (i % 15) * info.sign) * Math.PI * 2 / 360;

            let deg = degs[j];
            if (usemirror) {
              deg = -deg;
            }

            obj.q = _qvecaxis(
              [Math.cos(rotAng), Math.sin(rotAng), 0, 0],
              deg);

            //obj.q = _qmul(obj.q, q2);

            motionData.bones.push(obj);
          }
        }

        // 表情無し

        const filename = `rot14_${ampdeg}_${seed}${usemirror ? 'mi' : ''}_gr${m}.vmd`;

        const ab = await this.makeFile(motionData);
        this.downloadFile(new Blob([ab]), filename);
      }

    }

  }

  /**
   * 未実装
   */
  async downloadMotion15() {
    console.log('downloadMotion15');
    const param = this.gatherParam();
    const motionData = new MotionData();

    const { step, repeatnum, ampdeg, maxframe, seed } = param;

    const filename = `u2_${seed}.vmd`;

    let deg1 = ampdeg;
    let deg2 = ampdeg;
    const poses = {
      p0: [deg1, -deg1, -deg1, deg1, 0],
      p1: [0, 0, 0, 0, 0],
      pt: [0, 0, 0, 0, 0],
    };

    //// モーション
    for (let n = 0; n < repeatnum * 0 + 11; ++n) {
      let keydurs = [8, 8, 8, 6];
      let keyoffsets = [0];
      for (let i = 0; i < keydurs.length; ++i) {
        let val = keydurs[i];
        keyoffsets.push(keyoffsets[keyoffsets.length - 1] + val);
      }

      const kon = keyoffsets.length;
      for (let i = 0; i <= kon; ++i) {
        if (i === kon && n < repeatnum -1) {
          continue;
        }
        let frame = n * 30 + keyoffsets[i];
        if (frame > maxframe) {
          break;
        }

        // Y +++ 21
        // Y -+- 90
        const subbones = [
          `b006tree`,
          `b008tree`, // backward
          `b010tree`,
          `b012tree`, // top

          `b017tree`,
          `b019tree`, // forward
          `b021tree`,
          `b023tree`, // top
        ];
        /**
         * upper degs
         */
        let degs = [
          21, 21, 21, 21, -90, -90, +90, -90
        ];

        for (let j = 0; j < 8; ++j) { // ボーンループ
          const obj = new Bone();
          obj.frame = frame;
          //obj.name = `b0${15 + j * 2}tree`;
          obj.name = subbones[j];

          let sgn1 = 0;
          let sgn2 = 0;
          if ((i & 1) === 0) { // even
            sgn2 = (i === 0 || i === 4 || i === 8) ? 1 : -1;
          } else { // odd
            sgn1 = (i === 1 || i === 5 || i === 9) ? 1 : -1;
          }

          const q2 = _qaxis(Misc.YAXIS, degs[j]);
          switch (j) {
          case 0:
            obj.q = _qaxis(Misc.ZAXIS, -deg1 * sgn2);
            break;
          case 1:
            obj.q = _qaxis(Misc.ZAXIS, -deg1 * sgn1);
            break;
          case 2:
            obj.q = _qaxis(Misc.ZAXIS, deg1 * sgn2);
            break;
          case 3:
            obj.q = _qaxis(Misc.ZAXIS, deg1 * sgn1);
            break;

          case 4:
            obj.q = _qaxis(Misc.ZAXIS, -deg1 * sgn2);
            break;
          case 5:
            obj.q = _qaxis(Misc.ZAXIS, -deg1 * sgn1);
            break;
          case 6:
            obj.q = _qaxis(Misc.ZAXIS, deg1 * sgn2);
            break;
          case 7:
            obj.q = _qaxis(Misc.ZAXIS, deg1 * sgn1);            
            break;
          }
          obj.q = _qmul(obj.q, q2);

          motionData.bones.push(obj);
        }
      }

    }
    { // 表情無し
    }

    const ab = await this.makeFile(motionData);
    this.downloadFile(new Blob([ab]), filename);
  }

  /**
   * 垂直
   */
  async downloadMotion16() {
    console.log('downloadMotion16');
    const param = this.gatherParam();
    const motionData = new MotionData();

    const { step, repeatnum, ampdeg, maxframe, seed } = param;

    const filename = `vert16_${seed}.vmd`;

    //// モーション
    {
      for (let i = 0; i <= 15; ++i) {
        let frame = i * 2;
        const subbones = [
          //`b023tree`, // top
          //`b021tree`,
          `b019tree`,
          `b017tree`,
          `b015tree`,
        ];

        // X 軸回転で
        // 0(-1), 6, 12(+1), 18(+1), 24, 30(-1)
        const targetDist = 1;
        const amp = 0.5;
        let y = 0;
        if (frame >= 0 && frame <= 12) {
          y = frame / 6 - 1;
        } else if (frame >= 12 && frame <= 18) {
          y = 1;
        } else {
          y = (24 - frame) / 6;
        }
        y *= amp;
        let z = targetDist;

        const len = Math.sqrt(y ** 2 + z ** 2)
        /** 符号つき */
        const ang1 = Math.atan2(y, z);
        /** 片方 */
        const ang2 = Math.acos(len * 0.5 / 1);
        /** 山 */
        const ang3 = Math.PI - ang2 * 2;

        const abss = [ang1 - ang2, 0, Math.PI * 0.5];
        abss[1] = abss[0] + (Math.PI - ang3);

        const diffs = [abss[0], abss[1] - abss[0], abss[2] - abss[1]];


        for (let j = 0; j < 3; ++j) { // ボーンループ
          const obj = new Bone();
          obj.frame = frame;
          //obj.name = `b0${15 + j * 2}tree`;
          obj.name = subbones[j];

          obj.q = _qaxis(Misc.XAXIS, -diffs[2 - j] * 180 / Math.PI);

          motionData.bones.push(obj);
        }
      }

    }
    { // 表情無し
    }

    const ab = await this.makeFile(motionData);
    this.downloadFile(new Blob([ab]), filename);
  }

  /**
   * 
   * @param {Blob} blob 
   * @param {string} name 
   */
  downloadFile(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
  }

  /**
   * ファイル化する
   * @param {MotionData} motionData 
   * @returns 
   */
  async makeFile(motionData) {
    const buf = new ArrayBuffer(1024 * 128);
    const p = new DataView(buf);
    /**
     * 全体バイナリ中のオフセットバイト位置
     */
    let c = 0;

    /**
     * 
     * @param {string} ascii 
     * @param {number} num 全体のバイト数
     */
    const writeText = (ascii, num) => {
      const u2b = {
        '右': [0x89, 0x45],
        '胸': [0x8B, 0xB9],
        '左': [0x8D, 0xB6],
        'セ': [0x83, 0x5A],
        'ン': [0x83, 0x93],
        'タ': [0x83, 0x5E],
        'ー': [0x81, 0x5B],
        '上': [0x8F, 0xE3],
        '下': [0x89, 0xBA],
        '半': [0x94, 0xBC],
        '全': [0x91, 0x53],
        'て': [0x82, 0xC4],
        'の': [0x82, 0xCC],
        '親': [0x90, 0x65],
        '身': [0x90, 0x67],
        '２': [0x82, 0x51],
        '足': [0x91, 0xAB],
        'Ｉ': [0x82, 0x68],
        'Ｋ': [0x82, 0x6A],
        'つ': [0x82, 0xC2],
        'ま': [0x82, 0xDC],
        '先': [0x90, 0xE6],
      };

      for (let i = 0; i < num; ++i) {
        p.setUint8(c + i, 0);
      }
      const endPos = c + num;

      const len = ascii.length;
      for (let i = 0; i < len; ++i) {
        if (c >= endPos) {
          continue;
        }

        const pt = ascii.codePointAt(i);
        if (pt <= 0x7f) {
          p.setUint8(c, pt);
          c += 1;
          continue;
        }

        const over = String.fromCodePoint(pt);
        const bs = u2b[over];
        if (bs) {
          for (const bin of bs) {
            p.setUint8(c, bin);
            c += 1;
          }
          continue;
        }
        console.warn('無視', over);
      }
      c = endPos;
    };

    {
      writeText(motionData.header.magic, 30);
      writeText(motionData.header.name, 20);
    }

    {
      /**
       * @type {Bone[]}
       */
      const ks = motionData.bones;
      const num = ks.length;
      p.setInt32(c, num, true);
      c += 4;

      for (let i = 0; i < num; ++i) {
        const k = ks[i];
        writeText(k.name, 15);
        p.setInt32(c, k.frame, true);
        c += 4;
        for (let j = 0; j < 3; ++j) {
          p.setFloat32(c, k.p[j], true);
          c += 4;
        }
        for (let j = 0; j < 4; ++j) {
          p.setFloat32(c, k.q[j], true);
          c += 4;
        }
        const vs = k.makeArray();
        for (let j = 0; j < 64; ++j) {
          p.setUint8(c, vs[j]);
          c += 1;
        }
      }
    }
    {
      /**
       * @type {Bone[]}
       */
      const ks = motionData.morphs;
      const num = ks.length;
      p.setInt32(c, num, true);
      c += 4;
      for (let i = 0; i < num; ++i) {
        const k = ks[i];
        writeText(k.name, 15);
        p.setInt32(c, k.frame, true);
        c += 4;
        p.setFloat32(c, k.weight, true);
        c += 4;
      }
    }
    { // cam
      const num = 0;
      p.setInt32(c, num, true);
      c += 4;
    }
    { // light
      const num = 0;
      p.setInt32(c, num, true);
      c += 4;
    }
    { // shadow
      const num = 0;
      p.setInt32(c, num, true);
      c += 4;
    }
    { // visible, ik
      const num = 0;
      p.setInt32(c, num, true);
      c += 4;
    }

    return buf.slice(0, c);
  }

  calcRot(q) {
    const xv = [1, 0, 0, 0];
    const zv = [0, 0, 1, 0];
    const v2 = _qrot(q, zv);
    const ret = { yrot: 0, xrot: 0, zrot: 0, q: [...q] };

    const zvlen = Math.sqrt(v2[2] ** 2 + v2[0] ** 2);
    if (zvlen === 0.0) {
      const v3 = _qrot(q, xv);
      ret.yrot = -Math.atan2(v3[0], v3[2]);
      ret.xrot = Math.PI * 0.5 * (v2[1] < 0 ? -1 : 1);
    } else {
      ret.yrot = -Math.atan2(v2[0], v2[2]);
      if (false) {
        ret.yrot += Math.PI;
      }

      // 正回転
      const qy = _qaxis(Misc.YAXIS, ret.yrot * 180 / Math.PI);
      ret.q = _qmul(_qconj(qy), ret.q);

      ret.xrot = Math.acos(zvlen / 1);
      if (false) {
        ret.xrot = -ret.xrot;
      }

      const qx = _qaxis(Misc.XAXIS, ret.xrot * 180 / Math.PI);
      ret.q = _qmul(_qconj(qx), ret.q);

      const v4 = _qrot(ret.q, xv);
      ret.zrot = -Math.atan2(v4[1], v4[0]);

      const qz = _qaxis(Misc.ZAXIS, ret.zrot * 180 / Math.PI);
      ret.q = _qmul(_qconj(qz), ret.q);
      console.log('ret.q', ret.q,
        ret.zrot * 180 / Math.PI,
        ret.xrot * 180 / Math.PI,
        ret.yrot * 180 / Math.PI,        
      );
    }
    return ret;
  }

  calc() {

  }

}

const misc = new Misc();
misc.initialize();

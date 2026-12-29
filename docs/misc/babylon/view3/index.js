import {BinParser, ColmapImage} from "../../../lib/colmap/colmapbin.js";
import {Quaternion, Vector3} from "../../../lib/mathutil.js";


class Misc {
  constructor() {
    this.param = {
      pointsize: 4,
    };
    this.info = {};
  }

  async initialize() {
    try {
      const res = await fetch('info.json');
      const json = await res.json();
      this.info = json;
    } catch (ec) {
      console.warn('info not use', ec.message);
    }


    const search = new URLSearchParams(location.search);
    const param = {};
    for (const k of ['pointsize']) {
      if (!search.has(k)) {
        continue;
      }
      let val = search.get(k);
      try {
        val = Number.parseFloat(val);
        param[k] = val;
      } catch (e) {

      }
    }
    this.param = param;


    /** @type {HTMLCanvasElement} */
    const canvas = document.getElementById('maincanvas');
    //canvas.width = 512;
    //canvas.height = 288;
    const engine = new BABYLON.Engine(canvas, true, {
      preserveDrawingBuffer: true,
    });
    this.engine = engine;
    const scene = new BABYLON.Scene(engine);
    this.scene = scene;
    //scene.useRightHandedSystem = true;

    if (true) {
      /*
      const mmdWasmInstance = await BABYLONMMD.GetMmdWasmInstance(
        new BABYLONMMD.MmdWasmInstanceTypeMPR()
      );
      const physicsRuntime = new BABYLONMMD.MultiPhysicsRuntime(mmdWasmInstance);
      physicsRuntime.setGravity(new BABYLON.Vector3(0, -98, 0));
      physicsRuntime.register(scene);
*/
      const mmdRuntime = new BABYLONMMD.MmdRuntime(scene,
        //new BABYLONMMD.MmdBulletRuntime(physicsRuntime),
      );
      this.mmdRuntime = mmdRuntime;
      mmdRuntime.register(scene);

      mmdRuntime.playAnimation();
    }

    const camera = new BABYLON.ArcRotateCamera('camera',
      0, 0, 10, new BABYLON.Vector3(0, 10, 0),
      scene,
    );
    camera.position = new BABYLON.Vector3(2, 10, -25);
    //camera.position = new BABYLON.Vector3(0, 1, 2);
    camera.wheelPrecision = 20;
    //camera.wheelDeltaPercentage = 0.01;
    camera.minZ = 0.01;
    camera.attachControl();

    {
      window.addEventListener('resize', () => {
        engine.resize();
      });
    }

    {
      const light = new BABYLON.HemisphericLight('light',
        new BABYLON.Vector3(-0.75, 1, -0.5),
        scene,
      );
    }

    {
      const axes = new BABYLON.Debug.AxesViewer(scene, 1);
    }

    {
      const box = BABYLON.MeshBuilder.CreateBox('box', {
        width: 0.2, height: 0.3, depth: 0.4,
      }, scene);
    }

    engine.runRenderLoop(() => {
      scene.render();
    });

    //this.load(scene);

    {
      BABYLON.Inspector.Show(scene, {});
    }

    this.addHandler();

    await this.loadAnimations(scene);
    alert('loadAnimations done');
  }

  async deleteFiles() {
    const oRoot = await navigator.storage.getDirectory();
    const handles = [];
    for await (const [name, handle] of oRoot.entries()) {
      handles.push(handle);
    }
    for (const handle of handles) {
      console.log('removing...', handle.name);
      await oRoot.removeEntry(handle.name);
    }
  }

  addHandler() {

    {
      const el = window;
      el?.addEventListener('keyup', ev => {
        console.log(ev.type, ev.code, ev.key, ev);

        const re = /Digit(?<num>\d)/;
        {
          const m = re.exec(ev.code);
          if (m) {
            const num = Number.parseFloat(m.groups['num']);
            this.setAnimation(this.scene, num);
          }
        }

        switch (ev.code) {
          case 'KeyZ':
            this.loadFromOPFS(this.scene);
            break;
          case 'KeyD':
            this.deleteFiles();
            break;

          case 'KeyP':
            this.pauseAnimation();
            break;

          case 'KeyA':
            this.makeAnimations();
            break;
        }
      });
    }

    {
      const channel = new BroadcastChannel('view3-event');

      channel.addEventListener('message', ev => {
        console.log(ev.type, ev);
        switch (ev.data?.type) {
          case 'load':
            this.loadFromOPFS(this.scene);
            break;
        }
      });
    }

    /*
    for (const k of ['dragover', 'drop']) {
      document.body.addEventListener(k, ev => {
        ev.preventDefault();
        ev.stopPropagation();
        ev.dataTransfer.dropEffect = 'none';
      });
    } */

    //const el = document.querySelector('.drop');
    const el = document.body;
    el?.addEventListener('dragover', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.dataTransfer.dropEffect = 'link';
    });
    el?.addEventListener('drop', async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.dataTransfer.dropEffect = 'link';
      for (const file of ev.dataTransfer.files) {
        await this.onDrop(file);
      }
    });
  }

  /**
   * 共通にロードする
   * @param {File} file 
   */
  async onDrop(file) {
    console.log('onDrop', file.name);
    if (file.name === 'images.bin') {
      this.onImages(file);
      return;
    }

    const pluginOptions = {
    };
    const result = await BABYLON.ImportMeshAsync(file, this.scene, pluginOptions);
    if (file.name.endsWith('.ply')) {
      const mesh = result.meshes?.[0];
      if (mesh) {
        mesh.name = file.name;
        const mtl = mesh.material;
        console.log('mesh, mtl', mesh, mtl);
        if (!mtl) {
          const material = new BABYLON.MeshStandardMaterial('mtl1', this.scene);
          mesh.material = material;
        }
        //const el = document.getElementById('pointsize');
        //const size = Number.parseFloat(el?.value);

        const size = this.param.pointsize;
        if (Number.isFinite(size)) {
          mesh.material.pointSize = size;
        }
      }
    }

    console.log('onDrop', file.name);
  }

  /**
   * images.bin を受け取った場合の追加処理
   * @param {File} file 
   */
  async onImages(file) {
    console.log('onImages');

    const ab = await file.arrayBuffer();
    const parser = new BinParser();
    const images = parser.parseImage(ab, false);
    const num = images.images.length;
    const scene = this.scene;
    for (let i = 0; i < num; ++i) {
      /** @type {ColmapImage} */
      const img = images.images[i];
      {
        const node = new BABYLON.TransformNode(`${i}`, scene);
        const height = 0.4;
        const radius = 0.2;
        {
          const cyl = BABYLON.MeshBuilder.CreateCylinder(`cyl${i}`, {
            height,
            diameterTop: radius,
            diameterBottom: 0,
          }, scene);
          cyl.position = new BABYLON.Vector3(0, -height * 0.5, 0);
          cyl.parent = node;
        }
        if (false) {
          const sph = BABYLON.MeshBuilder.CreateSphere(`sph${i}`, {
            diameter: radius,
            radius: radius,
          }, scene);
          sph.position = new BABYLON.Vector3(0, 0, 1); // カメラ目線延長先
          sph.parent = node;
        }
        if (true) {
          const points = [
            new BABYLON.Vector3(0, 0, 0),
            new BABYLON.Vector3(0, 0, 5),
          ];
          const line = BABYLON.MeshBuilder.CreateLines(`line${i}`, {
            points,
          }, scene);
          line.color = new BABYLON.Color3(1, 0, 0);
          line.parent = node;
        }

        const vec = new Vector3(0, 0, 0).add(1, new Vector3(...img.t), -1);
        const conj = Quaternion.fromTopW(...img.wtop).conjugate();
        const origin = conj.rot(vec);
        node.position = origin;
        node.rotationQuaternion = conj;
      }
    }
  }

  /**
   * 
   * @param {BABYLON.Scene} scene 
   */
  async load(scene) {
    let url = './Zundamon_2025_VRM10A.vrm';
    console.log('load', url);
    const res = await fetch(url);
    const file = await res.blob();
    file.name = 'placeholder.glb';

    let gltf = {};
    const pluginOptions = {
      gltf: {
        /*
          extensionOptions: {
            VRM: {
              enabled: true,
              option1: 'hello world',
              option2: 42,
            }
          }, */
        /** @param {{bin: Object, json: Object}} loaderData */
        onParsed: (loaderData) => {
          console.log('onParsed', loaderData);
          gltf = loaderData;
        }
      }
    };

    /*
    BABYLON.LoadSceneAsync(url, scene.engine, {
      pluginOptions,
    }); */

    const result = await BABYLON.ImportMeshAsync(file, scene, {
      pluginOptions,
    });

    console.log('ImportMeshAsync', result);

    const vrm1 = gltf.json.extensions['VRMC_vrm'];
    { // ボーン
      const boneName = 'leftUpperArm';
      const hb = vrm1.humanoid.humanBones[boneName];
      const bone = gltf.json.nodes[hb.node];
      const node = bone._babylonTransformNode;
      node.rotation = new BABYLON.Vector3(Math.PI * 60 / 180, 0, 0);
    }
    { // 表情
      const rate = 1;
      const emoName = 'happy';
      const emo = vrm1.expressions.preset[emoName];
      for (const mb of emo.morphTargetBinds) {
        const node = gltf.json.nodes[mb.node];
        for (const mesh of node._primitiveBabylonMeshes) {
          const mtm = mesh.morphTargetManager;
          if (!mtm) {
            continue;
          }
          const target = mtm.getTarget(mb.index);
          target.influence = mb.weight * rate;
        }
      }
    }

  }

  /**
   * 
   * @param {BABYLON.Scene} scene 
   * @returns 
   */
  async load3ByBuffer(scene, param) {

    // 1. 事前に取得したPMXとテクスチャの ArrayBuffer がある前提
    const pmxBuffer = param.pmxBuffer;
    const referenceFiles = param.referenceFiles;

    // 3. LoadAssetContainerAsync でメモリから直接ロード
    const assetContainer = await BABYLON.LoadAssetContainerAsync(
      new Uint8Array(pmxBuffer), // ArrayBuffer ではなく Uint8Array (ArrayBufferView) にする
      scene,
      {
        pluginExtension: ".pmx", // 拡張子を明示する（.pmd の場合は ".pmd"）
        pluginOptions: {
          mmdmodel: {
            referenceFiles: referenceFiles // ここでテクスチャの配列を渡す
          }
        }
      }
    );

    // シーンに追加してメッシュを取得
    assetContainer.addAllToScene();
    const mmdMesh = assetContainer.meshes[0];

    const mmdRuntime = this.mmdRuntime;

    const mmdModel = mmdRuntime.createMmdModel(mmdMesh);
    console.log('3Model', mmdModel);
    let metadata = mmdModel.mesh.metadata;
    if (!metadata) {
      metadata = {};
      mmdModel.mesh.metadata = metadata;
    }
    metadata.name = 'model';
    console.log('load3ByBuffer');
    return { mmdModel };
  }

  disposeModel(scene) {
    if (this.mmdModel) {
      this.mmdRuntime.destroyMmdModel(this.mmdModel);
      this.mmdModel.mesh.dispose();
      this.mmdModel = null;
    }

    /*
    [...scene.meshes].forEach(m => {
      if (m?.metadata?.name === 'model') {
        console.log('dispose', m.metadata);
        m.dispose(false, true);
      }
    });
*/
  }


  async loadAnimations(scene) {
    console.log('loadAnimations');

    const loader = new BABYLONMMD.VmdLoader(scene);
    const motions = this.info?.motions || [];
    this.anims = [];
    for (let i = 0; i < motions.length; ++i) {
      const basename = motions[i];
      const name = `motion${i}`;

      const motion = await loader.loadAsync(name, basename);
      console.log('motion', motion.startFrame, motion.endFrame);

      const obj = {
        name,
        motion,
      };
      this.anims.push(obj);
    }
  }

  /**
   * モデルに対してモーションを適用したハンドルを生成して格納する
   */
  async makeAnimations() {
    const mmdModel = this.mmdModel;

    const anims = this.anims;
    for (let i = 0; i < anims.length; ++i) {
      const anim = anims[i];

      const rah = mmdModel.createRuntimeAnimation(anim.motion);
      anim.handle = rah;
    }
  }

  /**
   * 
   * @param {number} index 
   */
  setAnimation(scene, index) {
    const {mmdModel, mmdRuntime} = this;

    const anim = this.anims[index];

    mmdModel.setRuntimeAnimation(anim.handle);

    scene.resetLastAnimationTimeFrame();
    mmdRuntime.setManualAnimationDuration(anim.motion.endFrame);
    mmdRuntime.seekAnimation(0, true);
    mmdRuntime.isLooping = true;

    mmdRuntime.playAnimation();
    console.log('setAnimation', index);
  }


  pauseAnimation() {
    const {mmdRuntime} = this;
    mmdRuntime.pauseAnimation();
  }

  /**
   * 1つの関数で全部実行
   * @param {BABYLON.Scene} scene 
   */
  async loadFromOPFS(scene) {

    {
      this.disposeModel(scene);
      document.title = `${new Date().toLocaleTimeString()} - view3`;
    }

    // ハンドル取得
    const oRoot = await navigator.storage.getDirectory();
    const names = [];
    for await (const [k, v] of oRoot.entries()) {
      names.push(k);
    }

    const buf8s = [];
    for (const name of ['parametmiku.pmx', 'tex.png', 'sph.png']) {
      const fh = await oRoot.getFileHandle(name, {create: false});
      const f = await fh.getFile();
      const b8 = new Uint8Array(await f.arrayBuffer());
      buf8s.push(b8);
    }

    const referenceFiles = [
      {
        relativePath: "tex.png", // PMX内に記録されている相対パスと一致させる
        name: "tex.png",
        data: buf8s[1].buffer, // ArrayBuffer をそのまま渡す
      },
      {
        relativePath: "sph.png",
        name: "sph.png",
        data: buf8s[2].buffer,
      }
    ];

    // ロード
    const result = await this.load3ByBuffer(scene, {
      pmxBuffer: buf8s[0],
      referenceFiles,
    });
    this.mmdModel = result.mmdModel;

    await this.makeAnimations();
  }

}

const misc = new Misc();
globalThis.misc = misc;
misc.initialize();

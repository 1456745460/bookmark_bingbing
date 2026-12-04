(() => {
  const KEY_STORAGE = "startpage.privateKey";
  const PEM_RE = /-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA )?PRIVATE KEY-----/;

  function coded(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function supports() {
    return typeof crypto !== "undefined" && Boolean(crypto.subtle);
  }

  function normalize(text) {
    const source = String(text || "");
    const match = source.match(PEM_RE);
    return match ? match[0].trim() : source.trim();
  }

  function keyKind(pem) {
    return pem.startsWith("-----BEGIN RSA PRIVATE KEY-----") ? "pkcs1" : "pkcs8";
  }

  function base64ToBytes(base64) {
    const binary = atob(String(base64).replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function pemToDer(pem) {
    const body = pem
      .replace(/-----BEGIN [^-]+-----/, "")
      .replace(/-----END [^-]+-----/, "")
      .replace(/\s+/g, "");
    return base64ToBytes(body);
  }

  function readSavedKey() {
    try {
      return localStorage.getItem(KEY_STORAGE) || "";
    } catch {
      return "";
    }
  }

  function saveKey(pem) {
    try {
      localStorage.setItem(KEY_STORAGE, pem);
    } catch {
      /* private mode / quota: unlocking still works for this page view */
    }
  }

  function forgetKey() {
    try {
      localStorage.removeItem(KEY_STORAGE);
    } catch {
      /* ignore */
    }
  }

  async function decryptData(pem, locked) {
    if (!supports()) {
      throw coded("UNSUPPORTED", "当前环境不支持 WebCrypto，请用 HTTPS 或 localhost 打开。");
    }
    if (!locked || !locked.wrappedKey || !locked.iv || !locked.data) {
      throw coded("DATA_INVALID", "加密数据不完整。");
    }

    let privateKey;
    try {
      privateKey = await crypto.subtle.importKey(
        keyKind(pem),
        pemToDer(pem),
        { name: "RSA-OAEP", hash: "SHA-256" },
        false,
        ["decrypt"]
      );
    } catch {
      throw coded("BAD_PEM", "这不是有效的 RSA 私钥（需要 PEM 格式）。");
    }

    let rawAesKey;
    try {
      rawAesKey = await crypto.subtle.decrypt({ name: "RSA-OAEP" }, privateKey, base64ToBytes(locked.wrappedKey));
    } catch {
      throw coded("MISMATCH", "私钥与当前数据不匹配，请确认用的是最新导出的私钥。");
    }

    let payload;
    try {
      const aesKey = await crypto.subtle.importKey("raw", rawAesKey, "AES-GCM", false, ["decrypt"]);
      const plain = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: base64ToBytes(locked.iv), tagLength: 128 },
        aesKey,
        base64ToBytes(locked.data)
      );
      payload = JSON.parse(new TextDecoder().decode(plain));
    } catch {
      throw coded("MISMATCH", "数据解密失败，私钥可能不匹配或数据已损坏。");
    }

    if (!payload || !Array.isArray(payload.categories)) {
      throw coded("DATA_INVALID", "解密后的数据格式不正确。");
    }
    return payload;
  }

  window.STARTPAGE_LOCK = {
    KEY_STORAGE,
    supports,
    normalize,
    readSavedKey,
    saveKey,
    forgetKey,
    decryptData,
  };
})();

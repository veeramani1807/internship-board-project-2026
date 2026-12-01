(() => {
  const databaseName = "internhub-demo";
  const storeName = "applications";
  let databasePromise;

  function openDatabase() {
    if (!window.indexedDB) {
      return Promise.reject(new Error("This browser does not support local application storage."));
    }

    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => {
          const database = request.result;
          const store = database.createObjectStore(storeName, { keyPath: "referenceId" });
          store.createIndex("internshipApplicant", ["internshipId", "emailNormalized"], { unique: true });
        };
        request.onsuccess = () => {
          const database = request.result;
          database.onversionchange = () => database.close();
          resolve(database);
        };
        request.onerror = () => reject(request.error || new Error("Could not open application storage."));
        request.onblocked = () => reject(new Error("Application storage is busy in another tab. Close other InternHub tabs and try again."));
      }).catch((error) => {
        databasePromise = null;
        throw error;
      });
    }

    return databasePromise;
  }

  function saveApplication(application) {
    return openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      const request = transaction.objectStore(storeName).add(application);
      let requestError = null;

      request.onerror = () => {
        requestError = request.error;
      };
      transaction.oncomplete = () => resolve(application);
      transaction.onabort = () => {
        if (requestError && requestError.name === "ConstraintError") {
          const error = new Error("An application for this internship already exists for this email address.");
          error.name = "DuplicateApplicationError";
          reject(error);
          return;
        }
        reject(transaction.error || requestError || new Error("The application could not be saved."));
      };
    }));
  }

  function getApplication(referenceId) {
    return openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, "readonly");
      const request = transaction.objectStore(storeName).get(referenceId);
      let application = null;

      request.onsuccess = () => {
        application = request.result || null;
      };
      transaction.oncomplete = () => resolve(application);
      transaction.onabort = () => reject(transaction.error || new Error("The application could not be read."));
    }));
  }

  window.InternshipApplicationStorage = Object.freeze({
    saveApplication,
    getApplication
  });
})();

using UnityEngine;
using System.IO;
using System.Collections;
using UnityEngine.Networking;
using Comfort.Common;
using EFT.UI;
using System.Threading.Tasks;
using System;

namespace friendlyPMC.Modules
{
    internal class RadioSound : MonoBehaviour
    {
        private AudioClip radioSounnd;

        private AudioClip locationPing;

        public async void Enable()
        {
            string dllPath = Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);

            string soundFilePath = Path.Combine(dllPath, "friendlyPMC", "RadioChat.wav");

            radioSounnd = await LoadAudioClip("file://" + soundFilePath);

            soundFilePath = Path.Combine(dllPath, "friendlyPMC", "locationPing.wav");
            locationPing = await LoadAudioClip("file://" + soundFilePath);

        }


        public static async Task<AudioClip> LoadAudioClip(string uri)
        {
            using (UnityWebRequest req = UnityWebRequestMultimedia.GetAudioClip(uri, AudioType.UNKNOWN))
            {
                var asyncOperation = req.SendWebRequest();

                while (!asyncOperation.isDone) await Task.Yield();

                if (!req.isNetworkError && !req.isHttpError)
                {
                    var result = DownloadHandlerAudioClip.GetContent(req);
                    if(result.name == null || result.name == "") result.name = Path.GetFileName(uri);

                    result.LoadAudioData();

                    Logger.LogInfo($"Sound loaded: {result.name}, Samples: {result.samples}, Frequency: {result.frequency}");

                    return result;
                }
                else
                {
                    Logger.LogError($"Failed to load audio file: {req.error}");
                    return null;
                }
            }
        }

        public void PlayRadioSound()
        {
            if (radioSounnd != null)
            {
                try
                {
                    if (Singleton<GUISounds>.Instantiated)
                    {
                        float level = (friendlyPMC.statusSound.Value / 100f) * 0.5f;
                        BetterAudio masterSound = Singleton<BetterAudio>.Instance;
                        Singleton<GUISounds>.Instance.PlaySound(radioSounnd, true, false, level);
                        Modules.Logger.LogInfo($"Playing radio sound");
                    }
                }
                catch (System.Exception e)
                {
                    Logger.LogError(e);
                }
            }
        }

        public void PlayLocationSound(Vector3 pos)
        {
            if (locationPing != null)
            {
                try
                {
                    if (Singleton<BetterAudio>.Instantiated)
                    {
                        float level = (friendlyPMC.statusSound.Value / 100f) * 0.8f;
                        BetterAudio masterSound = Singleton<BetterAudio>.Instance;
                        masterSound.PlayAtPoint(pos, locationPing, BetterAudio.AudioSourceGroupType.Environment, 1, 1f, EOcclusionTest.None, null, true, true);
                        Modules.Logger.LogInfo($"Playing location sound");
                    }
                }
                catch (System.Exception e)
                {
                    Logger.LogError(e);
                }
            }
        }
    }

}
using UnityEngine;
using System.IO;
using System.Collections;
using UnityEngine.Networking;
using Comfort.Common;
using EFT.UI;
using System.Threading.Tasks;
using System;
using System.Collections.Generic;

namespace friendlyPMC.Modules
{
    internal class RadioSound : MonoBehaviour
    {

        private AudioSource audioSourceRadio;
        private AudioSource audioSourceLocation;

        public void Enable()
        {

            GetSound().ContinueWith((task) =>
            {
                if (task.IsCompleted)
                {
                    if (task.Result != null)
                    {
                        if (task.Result.Count > 0)
                        {
                            audioSourceRadio = gameObject.GetOrAddComponent<AudioSource>();
                            audioSourceRadio.clip = task.Result[0];
                            audioSourceRadio.loop = false;
                            audioSourceRadio.playOnAwake = false;
                            audioSourceRadio.spatialBlend = 1f;
                            audioSourceRadio.mute = false;
                        }
                        if (task.Result.Count > 1)
                        {
                            audioSourceLocation = gameObject.GetOrAddComponent<AudioSource>();
                            audioSourceLocation.clip = task.Result[1];
                            audioSourceLocation.loop = false;
                            audioSourceLocation.playOnAwake = false;
                            audioSourceLocation.spatialBlend = 1f;
                            audioSourceLocation.mute = false;
                        }
                    }
                }
            }, TaskScheduler.FromCurrentSynchronizationContext()).HandleExceptions();

        }

        private async Task<List<AudioClip>> GetSound()
        {
            List<AudioClip> audioClips = new List<AudioClip>();
            string dllPath = Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);

            string soundFilePath = Path.Combine(dllPath, "friendlyPMC", "RadioChat.wav");

            audioClips.Add(await LoadAudioClip("file://" + soundFilePath));

            soundFilePath = Path.Combine(dllPath, "friendlyPMC", "locationPing.wav");
            audioClips.Add(await LoadAudioClip("file://" + soundFilePath));

            return audioClips;
        }


        public static async Task<AudioClip> LoadAudioClip(string uri)
        {

            using (UnityWebRequest req = UnityWebRequestMultimedia.GetAudioClip(uri, AudioType.WAV))
            {
                var asyncOperation = req.SendWebRequest();

                while (!asyncOperation.isDone) await Task.Yield();

                if (!req.isNetworkError && !req.isHttpError)
                {
                    var result = DownloadHandlerAudioClip.GetContent(req);
                    if (result.name == null || result.name == "") result.name = Path.GetFileName(uri);

                    result.LoadAudioData();
                    while (result.loadState != AudioDataLoadState.Loaded) await Task.Yield();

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
            try
            {
                if (audioSourceRadio != null)
                {
                    audioSourceRadio.volume = (friendlyPMC.statusSound.Value / 100f) * 0.5f;
                    audioSourceRadio.Play();
                }
            }
            catch (System.Exception e)
            {
                Logger.LogError(e);
            }
        }

        public void PlayLocationSound(Vector3 pos)
        {
            if (audioSourceLocation != null)
            {
                try
                {
                    if (Singleton<BetterAudio>.Instantiated)
                    {
                        float level = (friendlyPMC.statusSound.Value / 100f) * 0.8f;
                        BetterAudio masterSound = Singleton<BetterAudio>.Instance;
                        masterSound.PlayAtPoint(pos, audioSourceLocation.clip, BetterAudio.AudioSourceGroupType.Environment, 1, 1f, EOcclusionTest.None, null, true, true);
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
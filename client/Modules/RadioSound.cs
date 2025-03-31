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


        private AudioClip radioClip;
        private AudioClip locationClip;

        public async void Enable()
        {

            List<AudioClip> sounds = await GetSound();
            radioClip = sounds[0];
            Modules.Logger.LogInfo("At load - radioClip details " + radioClip.length + " and sample " + radioClip.samples);
            locationClip = sounds[1];
        }

        private async Task<List<AudioClip>> GetSound()
        {
            List<AudioClip> audioClips = new List<AudioClip>();
            string dllPath = Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);

            string soundFilePath = Path.Combine(dllPath, "radiochat.ogg");
            
            audioClips.Add(await LoadAudioClip("file://" + soundFilePath));

            soundFilePath = Path.Combine(dllPath, "locationping.ogg");
            audioClips.Add(await LoadAudioClip("file://" + soundFilePath));

            return audioClips;
        }


        public static async Task<AudioClip> LoadAudioClip(string uri)
        {

            using (UnityWebRequest req = UnityWebRequestMultimedia.GetAudioClip(uri, AudioType.OGGVORBIS))
            {
                var asyncOperation = req.SendWebRequest();

                while (!asyncOperation.isDone) await Task.Yield();

                if (!req.isNetworkError && !req.isHttpError)
                {
                    var result = DownloadHandlerAudioClip.GetContent(req);

                    result.LoadAudioData();
                    while (result.loadState != AudioDataLoadState.Loaded) await Task.Yield();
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
                float level = (friendlyPMC.statusSound.Value / 100f) * 0.5f;

                Modules.Logger.LogInfo("At play radioClip details " + radioClip.length + " and sample " + radioClip.samples);
                Singleton<GUISounds>.Instance.PlaySound(radioClip);
                Modules.Logger.LogInfo($"Playing radio sound");
            }
            catch (System.Exception e)
            {
                Logger.LogError(e);
            }
        }

        public void PlayLocationSound(Vector3 pos)
        {
            /*if (audioSourceLocation != null)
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
            }*/
        }
    }

}
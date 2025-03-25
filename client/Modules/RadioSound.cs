using UnityEngine;
using System.IO;
using System.Collections;
using UnityEngine.Networking;

namespace friendlyPMC.Modules
{
    internal class RadioSound : MonoBehaviour
    {
        private AudioSource audioSourceRadio;
        private AudioSource audioSourceLocation;
        private AudioClip radioSounnd;

        private AudioClip locationPing;

        public void Enable()
        {
            audioSourceRadio = gameObject.AddComponent<AudioSource>();
            audioSourceLocation = gameObject.AddComponent<AudioSource>();

            string dllPath = Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);

            string soundFilePath = Path.Combine(dllPath, "friendlyPMC", "RadioChat.wav");
            StartCoroutine(LoadRadioAudioClip(soundFilePath));

            soundFilePath = Path.Combine(dllPath, "friendlyPMC", "locationPing.wav");
            StartCoroutine(LoadLocationAudioClip(soundFilePath));


        }

        private IEnumerator LoadRadioAudioClip(string filePath)
        {
            if (File.Exists(filePath))
            {
                using (UnityWebRequest req = UnityWebRequestMultimedia.GetAudioClip("file:///" + filePath, AudioType.WAV))
                {
                    yield return req.SendWebRequest();

                    if (req.isNetworkError || req.isHttpError)
                    {
                        Logger.LogError($"Failed to load audio file: {req.error}"); ;
                        yield break;
                    }

                    radioSounnd = DownloadHandlerAudioClip.GetContent(req);
                    Modules.Logger.LogInfo("Length of radio sound: " + radioSounnd.length);
                    yield break;
                }
            }
            else
            {
                Logger.LogError($"Audio file not found: {filePath}");
                yield break;
            }
        }

        private IEnumerator LoadLocationAudioClip(string filePath)
        {
            if (File.Exists(filePath))
            {
                using (UnityWebRequest req = UnityWebRequestMultimedia.GetAudioClip("file:///" + filePath, AudioType.WAV))
                {
                    yield return req.SendWebRequest();

                    if (req.isNetworkError || req.isHttpError)
                    {
                        Logger.LogError($"Failed to load audio file: {req.error}"); ;
                        yield break;
                    }

                    locationPing = DownloadHandlerAudioClip.GetContent(req);
                    yield break;
                }
            }
            else
            {
                Logger.LogError($"Audio file not found: {filePath}");
                yield break;
            }
        }

        public void PlayRadioSound()
        {
            if (radioSounnd != null)
            {
                try
                {
                    audioSourceRadio.enabled = true;
                    audioSourceRadio.panStereo = 0.0f;
                    float level = (friendlyPMC.statusSound.Value / 100f) * 0.5f;
                    audioSourceRadio.volume = level;
                    audioSourceRadio.PlayOneShot(radioSounnd);
                    Modules.Logger.LogInfo("Playing radio sound as volume " + level);
                }
                catch (System.Exception e)
                {
                    Logger.LogError(e);
                }
            }
            else
            {
                Logger.LogError("Radio sound not loaded");
            }
        }

        public void PlayLocationSound(float stereoPan)
        {
            if (locationPing != null)
            {
                try
                {
                    audioSourceLocation.enabled = true;
                    audioSourceLocation.panStereo = stereoPan;
                    audioSourceLocation.volume = (friendlyPMC.statusSound.Value / 100f) * 0.2f;
                    audioSourceLocation.PlayOneShot(locationPing);
                }
                catch (System.Exception e)
                {
                    Logger.LogError(e);
                }
            }
            else
            {
                Logger.LogError("Location sound not loaded");
            }
        }
    }

}